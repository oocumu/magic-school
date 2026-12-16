package com.academy.service;

import com.academy.domain.*;
import com.academy.exception.BusinessException;
import com.academy.exception.NotFoundException;
import com.academy.repository.AlchemyLogRepository;
import com.academy.repository.InventoryRepository;
import com.academy.repository.MemberRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * 물약 공방: 채집 → 가마솥 조합 → 상점 판매/구매.
 * 가방(Inventory)과 골드(Member.coins)를 바꾸고, 모든 행동을 AlchemyLog 에 남긴다.
 *
 * 역할: 물약 공방 규칙: 채집(쿨타임·확률) → 조합(재료 확인·등급) → 판매/구매(골드). 모든 행동을 alchemy_log 에 기록.
 * 누가 부르나: AlchemyApiController(/api/alchemy/*), MyPageController(물약 카드), DemoDataInitializer(grade)
 * 누구를 부르나: MemberRepository, InventoryRepository, AlchemyLogRepository, GatherCooldowns
 */
@Service
@Transactional(readOnly = true)
public class AlchemyService {

    private static final Logger log = LoggerFactory.getLogger(AlchemyService.class);

    private final MemberRepository memberRepository;
    private final InventoryRepository inventoryRepository;
    private final AlchemyLogRepository logRepository;
    private final GatherCooldowns cooldowns;
    private final Random random = new Random();

    public AlchemyService(MemberRepository memberRepository, InventoryRepository inventoryRepository,
                          AlchemyLogRepository logRepository, GatherCooldowns cooldowns) {
        this.memberRepository = memberRepository;
        this.inventoryRepository = inventoryRepository;
        this.logRepository = logRepository;
        this.cooldowns = cooldowns;
    }

    // ── 응답 모양 (JSON) ──
    public record ItemRef(String key, String label, String emoji) {
        static ItemRef of(AlchemyItem i) { return new ItemRef(i.name(), i.getLabel(), i.getEmoji()); }
    }
    public record ItemView(String key, String label, String emoji, String kind, int qty, int sellPrice, String color) { }
    public record IngredientView(String key, String label, String emoji, int qty, int have) { }
    /** 가마솥 단계 하나 (type: ADD/HEAT/STIR, dir: CW/CCW) */
    public record StepView(String type, String item, String label, String emoji, String color, int qty, int level, String dir) { }
    public record RecipeView(String key, String label, String emoji, String description, String color,
                             List<IngredientView> ingredients, int sellPrice, boolean canBrew, List<StepView> steps) { }
    public record MeView(int coins, long brewed, List<ItemView> items, List<RecipeView> recipes, Map<String, Integer> cooldowns) { }
    public record GatherResult(ItemRef item, int qty, boolean rare, int cooldownSec) { }
    public record BrewResult(ItemRef potion, int qty, String grade, int quality) { }
    public record SellResult(int coins, int earned) { }
    public record ShopItem(String key, String label, String emoji, int price) { }
    public record ShopView(List<ShopItem> buy) { }
    public record BuyResult(int coins, int spent) { }

    /** 채집 쿨타임이 남았을 때 → 전역 예외 처리기(ApiExceptionHandler)가 429 + retryAfterSec JSON 으로 바꾼다 */
    public static class CooldownException extends BusinessException {
        private final int retryAfterSec;
        public CooldownException(int retryAfterSec) {
            super(429, "아직 자라는 중이에요 (" + retryAfterSec + "초)");
            this.retryAfterSec = retryAfterSec;
        }
        public int getRetryAfterSec() { return retryAfterSec; }
    }

    // ── 조회 ──
    public MeView me(Long memberId) {
        Member m = member(memberId);
        Map<AlchemyItem, Integer> bag = bag(memberId);
        List<ItemView> items = new ArrayList<>();
        for (AlchemyItem i : AlchemyItem.values()) {          // 목록 순서 = enum 순서 (재료 → 물약)
            int q = bag.getOrDefault(i, 0);
            if (q > 0) items.add(new ItemView(i.name(), i.getLabel(), i.getEmoji(), i.getKind().name(), q, i.getSellPrice(), i.getColor()));
        }
        List<RecipeView> recipes = new ArrayList<>();
        for (AlchemyRecipe r : AlchemyRecipe.values()) {
            List<IngredientView> ing = new ArrayList<>();
            boolean can = true;
            for (var e : r.getIngredients().entrySet()) {
                int have = bag.getOrDefault(e.getKey(), 0);
                if (have < e.getValue()) can = false;
                ing.add(new IngredientView(e.getKey().name(), e.getKey().getLabel(), e.getKey().getEmoji(), e.getValue(), have));
            }
            AlchemyItem p = r.getPotion();
            List<StepView> steps = r.getSteps().stream().map(st -> st.item() == null
                    ? new StepView(st.type(), null, null, null, null, st.qty(), st.level(), st.dir())
                    : new StepView(st.type(), st.item().name(), st.item().getLabel(), st.item().getEmoji(), st.item().getColor(),
                        st.qty(), st.level(), st.dir())).toList();
            recipes.add(new RecipeView(r.name(), p.getLabel(), p.getEmoji(), r.getDescription(), p.getColor(), ing, p.getSellPrice(), can, steps));
        }
        return new MeView(m.getCoins(), logRepository.sumBrewed(memberId), items, recipes,
                cooldowns.active(memberId, System.currentTimeMillis()));
    }

    public ShopView shop() {
        List<ShopItem> list = Arrays.stream(AlchemyItem.values()).filter(i -> i.getBuyPrice() > 0)
                .map(i -> new ShopItem(i.name(), i.getLabel(), i.getEmoji(), i.getBuyPrice())).toList();
        return new ShopView(list);
    }

    // ── 채집 ──
    @Transactional
    public GatherResult gather(Long memberId, String spotId) {
        GatherSpotType type = GatherSpotType.ofSpot(spotId)
                .orElseThrow(() -> new BusinessException("그런 채집 장소는 없어요."));
        long now = System.currentTimeMillis();
        int left = cooldowns.secondsLeft(memberId, spotId, now);
        if (left > 0) throw new CooldownException(left);
        Member m = member(memberId);
        GatherSpotType.Drop drop = type.roll(random);
        int qty = drop.rare() ? 1 : (random.nextInt(100) < 25 ? 2 : 1);   // 가끔 두 개
        addItem(m, drop.item(), qty);
        cooldowns.start(memberId, spotId, type.getCooldownSec(), now);
        log.info("채집: {} 님 {} → {} x{}{}", m.getNickname(), spotId, drop.item().getLabel(), qty, drop.rare() ? " (희귀!)" : "");
        logRepository.save(new AlchemyLog(m, AlchemyLog.Action.GATHER, drop.item(), qty, 0, spotId));
        return new GatherResult(ItemRef.of(drop.item()), qty, drop.rare(), type.getCooldownSec());
    }

    // ── 조합 ──
    /** 실패로 치는 품질 경계 (이 밑이면 "실패한 물약") */
    public static final int FAIL_BELOW = 20;

    /** 조리 점수(0~100) → 등급. 85 이상 "완벽"이면 물약 2병, 20 미만은 실패. */
    public static String grade(int quality) {
        if (quality < FAIL_BELOW) return "실패";
        if (quality >= 85) return "완벽";
        if (quality >= 50) return "좋음";
        return "평범";
    }

    @Transactional
    public BrewResult brew(Long memberId, String recipeKey, int quality) {
        AlchemyRecipe r = AlchemyRecipe.find(recipeKey).orElseThrow(() -> new BusinessException("그런 조합법은 없어요."));
        int q = Math.max(0, Math.min(100, quality));
        Member m = member(memberId);
        Map<AlchemyItem, Integer> bag = bag(memberId);
        List<String> missing = new ArrayList<>();
        r.getIngredients().forEach((item, need) -> {
            int have = bag.getOrDefault(item, 0);
            if (have < need) missing.add(item.getLabel() + " " + (need - have) + "개");
        });
        if (!missing.isEmpty()) throw new BusinessException("재료가 모자라요: " + String.join(", ", missing));
        r.getIngredients().forEach((item, need) -> removeItem(memberId, item, need));
        String grade = grade(q);
        // 실패해도 재료는 이미 솥에 들어갔으니 사라지고, 질척한 실패작 한 병이 남는다
        AlchemyItem result = "실패".equals(grade) ? AlchemyItem.FAILED_POTION : r.getPotion();
        int made = "완벽".equals(grade) ? 2 : 1;
        addItem(m, result, made);
        logRepository.save(new AlchemyLog(m, AlchemyLog.Action.BREW, result, made, 0, grade + " " + q));
        log.info("물약 조합: {} 님 {} x{} ({})", m.getNickname(), result.getLabel(), made, grade);
        return new BrewResult(ItemRef.of(result), made, grade, q);
    }

    // ── 상점 ──
    @Transactional
    public SellResult sell(Long memberId, String itemKey, int qty) {
        AlchemyItem item = AlchemyItem.find(itemKey).orElseThrow(() -> new BusinessException("그런 아이템은 없어요."));
        if (qty < 1 || qty > 999) throw new BusinessException("1~999개까지 팔 수 있어요.");
        Member m = member(memberId);
        removeItem(memberId, item, qty);
        int earned = item.getSellPrice() * qty;
        m.addCoins(earned);
        log.info("판매: {} 님 {} x{} → +{} 골드 (보유 {})", m.getNickname(), item.getLabel(), qty, earned, m.getCoins());
        logRepository.save(new AlchemyLog(m, AlchemyLog.Action.SELL, item, qty, earned, null));
        return new SellResult(m.getCoins(), earned);
    }

    @Transactional
    public BuyResult buy(Long memberId, String itemKey, int qty) {
        AlchemyItem item = AlchemyItem.find(itemKey).filter(i -> i.getBuyPrice() > 0)
                .orElseThrow(() -> new BusinessException("상점에서 팔지 않는 물건이에요."));
        if (qty < 1 || qty > 99) throw new BusinessException("1~99개까지 살 수 있어요.");
        Member m = member(memberId);
        int cost = item.getBuyPrice() * qty;
        if (m.getCoins() < cost) throw new BusinessException("골드가 모자라요. (필요 " + cost + " · 가진 " + m.getCoins() + ")");
        m.addCoins(-cost);
        addItem(m, item, qty);
        log.info("구매: {} 님 {} x{} → -{} 골드 (보유 {})", m.getNickname(), item.getLabel(), qty, cost, m.getCoins());
        logRepository.save(new AlchemyLog(m, AlchemyLog.Action.BUY, item, qty, -cost, null));
        return new BuyResult(m.getCoins(), cost);
    }

    // ── 내부 도우미 ──
    private Member member(Long id) {
        return memberRepository.findById(id).orElseThrow(() -> new NotFoundException("회원을 찾을 수 없어요."));
    }

    private Map<AlchemyItem, Integer> bag(Long memberId) {
        Map<AlchemyItem, Integer> map = new EnumMap<>(AlchemyItem.class);
        for (Inventory inv : inventoryRepository.findByMemberIdOrderByIdAsc(memberId)) map.put(inv.getItem(), inv.getQty());
        return map;
    }

    private void addItem(Member m, AlchemyItem item, int qty) {
        Inventory inv = inventoryRepository.findByMemberIdAndItem(m.getId(), item)
                .orElseGet(() -> inventoryRepository.save(new Inventory(m, item)));
        inv.add(qty);
    }

    private void removeItem(Long memberId, AlchemyItem item, int qty) {
        Inventory inv = inventoryRepository.findByMemberIdAndItem(memberId, item).orElse(null);
        if (inv == null || inv.getQty() < qty) {
            throw new BusinessException(item.getLabel() + "이(가) 모자라요. (가진 " + (inv == null ? 0 : inv.getQty()) + "개)");
        }
        inv.remove(qty);
    }
}
