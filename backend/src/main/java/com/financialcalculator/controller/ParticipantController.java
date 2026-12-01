package com.financialcalculator.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/participants")
@CrossOrigin
public class ParticipantController {

    private final JdbcTemplate jdbcTemplate;

    public ParticipantController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // Get all participants
    @GetMapping
    public List<Map<String, Object>> getParticipants() {
        return jdbcTemplate.queryForList(
                "SELECT id, name, created_at FROM participants ORDER BY id"
        );
    }

    // Add a participant
    @PostMapping
    public Map<String, Object> addParticipant(
            @RequestBody Map<String, String> request) {

        String name = request.get("name");

        if (name == null || name.trim().isEmpty()) {
            throw new IllegalArgumentException(
                    "Participant name cannot be empty"
            );
        }

        name = name.trim();

        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM participants WHERE LOWER(name) = LOWER(?)",
                Integer.class,
                name
        );

        if (count != null && count > 0) {
            throw new IllegalArgumentException(
                    "Participant already exists"
            );
        }

        jdbcTemplate.update(
                "INSERT INTO participants (name) VALUES (?)",
                name
        );

        return jdbcTemplate.queryForMap(
                "SELECT id, name, created_at FROM participants WHERE name = ?",
                name
        );
    }

    // Delete a participant
    @DeleteMapping("/{id}")
    public Map<String, String> deleteParticipant(@PathVariable Long id) {

        Map<String, Object> participant = jdbcTemplate.queryForMap(
                "SELECT id, name FROM participants WHERE id = ?",
                id
        );

        String name = (String) participant.get("name");

        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM expense_shares WHERE member_name = ?",
                Integer.class,
                name
        );

        if (count != null && count > 0) {
            throw new IllegalArgumentException(
                    "Cannot delete a participant who has existing expense records"
            );
        }

        jdbcTemplate.update(
                "DELETE FROM participants WHERE id = ?",
                id
        );

        return Map.of("message", "Participant deleted successfully");
    }
}