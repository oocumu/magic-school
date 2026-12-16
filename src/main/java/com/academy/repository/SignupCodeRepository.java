package com.academy.repository;

import com.academy.domain.SignupCode;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 */
public interface SignupCodeRepository extends JpaRepository<SignupCode, Long> {
    Optional<SignupCode> findByCode(String code);
    boolean existsByCode(String code);
    List<SignupCode> findAllByOrderByCreatedAtDesc();
}
