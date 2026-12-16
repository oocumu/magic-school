package com.academy.domain;

import jakarta.persistence.*;

/**
 * 가방: 회원이 가진 아이템과 개수 (회원+아이템 하나당 한 줄).
 *
 * 역할: DB inventory 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: AlchemyService(addItem/removeItem)
 * 누구를 부르나: Member, AlchemyItem
 */
@Entity
@Table(name = "inventory", uniqueConstraints = @UniqueConstraint(columnNames = {"member_id", "item"}))
public class Inventory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private AlchemyItem item;

    @Column(nullable = false)
    private int qty;

    protected Inventory() { }

    public Inventory(Member member, AlchemyItem item) {
        this.member = member;
        this.item = item;
        this.qty = 0;
    }

    public void add(int n) { this.qty += n; }

    public void remove(int n) {
        if (n > qty) throw new IllegalStateException("수량이 모자라요");
        this.qty -= n;
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public AlchemyItem getItem() { return item; }
    public int getQty() { return qty; }
}
