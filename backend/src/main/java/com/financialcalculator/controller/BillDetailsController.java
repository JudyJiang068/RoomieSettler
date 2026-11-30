
package com.financialcalculator.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/bills")
@CrossOrigin(origins = "*")
public class BillDetailsController {

    private final JdbcTemplate jdbcTemplate;

    public BillDetailsController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // View complete expense details for a bill
    @GetMapping("/{billId}/details")
    public ResponseEntity<?> getBillDetails(
            @PathVariable Long billId) {

        if (billId == null || billId <= 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Invalid bill ID.")
            );
        }

        // Get bill information
        String billSql = """
                SELECT id, title, amount, currency, created_at
                FROM bills
                WHERE id = ?
                """;

        List<Map<String, Object>> bills =
                jdbcTemplate.queryForList(billSql, billId);

        if (bills.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(
                    Map.of("error", "Bill not found.")
            );
        }

        Map<String, Object> bill = bills.get(0);

        // Get all receipt items
        String itemSql = """
                SELECT id, item_name, amount, paid_by
                FROM bill_items
                WHERE bill_id = ?
                ORDER BY id
                """;

        List<Map<String, Object>> itemRows =
                jdbcTemplate.queryForList(itemSql, billId);

        List<Map<String, Object>> items = new ArrayList<>();

        BigDecimal totalItemAmount = BigDecimal.ZERO;
        BigDecimal totalAssignedAmount = BigDecimal.ZERO;

        for (Map<String, Object> item : itemRows) {

            Long itemId = ((Number) item.get("id")).longValue();

            BigDecimal amount =
                    new BigDecimal(item.get("amount").toString());

            totalItemAmount = totalItemAmount.add(amount);

            // Get participants and their shares
            String shareSql = """
                    SELECT member_name, share_amount
                    FROM expense_shares
                    WHERE item_id = ?
                    ORDER BY member_name
                    """;

            List<Map<String, Object>> shareRows =
                    jdbcTemplate.queryForList(shareSql, itemId);

            List<Map<String, Object>> shares = new ArrayList<>();

            BigDecimal assignedAmount = BigDecimal.ZERO;

            for (Map<String, Object> share : shareRows) {

                BigDecimal shareAmount =
                        new BigDecimal(
                                share.get("share_amount").toString()
                        );

                assignedAmount = assignedAmount.add(shareAmount);

                shares.add(Map.of(
                        "participant", share.get("member_name"),
                        "shareAmount", shareAmount
                ));
            }

            totalAssignedAmount =
                    totalAssignedAmount.add(assignedAmount);

            Map<String, Object> itemDetails = new LinkedHashMap<>();

            itemDetails.put("itemId", itemId);
            itemDetails.put("itemName", item.get("item_name"));
            itemDetails.put("amount", amount);
            itemDetails.put("paidBy", item.get("paid_by"));
            itemDetails.put("shares", shares);
            itemDetails.put("assignedAmount", assignedAmount);
            itemDetails.put(
                    "fullyAssigned",
                    amount.compareTo(assignedAmount) == 0
            );

            items.add(itemDetails);
        }

        Map<String, Object> result = new LinkedHashMap<>();

        result.put("bill", bill);
        result.put("items", items);
        result.put("totalItemAmount", totalItemAmount);
        result.put("totalAssignedAmount", totalAssignedAmount);

        return ResponseEntity.ok(result);
    }
}
