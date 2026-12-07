package com.financialcalculator.controller;

import com.financialcalculator.model.SplitResponse;
import com.financialcalculator.service.CalculatorService;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;

import java.math.BigDecimal;
import java.util.Map;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import java.util.ArrayList;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/calculator")
@CrossOrigin(origins = "*")
public class CalculatorController {

    private final CalculatorService calculatorService;
    private final JdbcTemplate jdbcTemplate;

    public CalculatorController(
            CalculatorService calculatorService,
            JdbcTemplate jdbcTemplate) {
        this.calculatorService = calculatorService;
        this.jdbcTemplate = jdbcTemplate;
    }
    // Original equal split API
    @GetMapping("/split")
    public ResponseEntity<?> calculateSplit(
            @RequestParam BigDecimal amount,
            @RequestParam int people) {

        try {
            SplitResponse result =
                    calculatorService.calculateSplit(
                            amount, people
                    );

            return ResponseEntity.ok(result);

        } catch (IllegalArgumentException e) {

            return ResponseEntity.badRequest().body(
                    Map.of("error", e.getMessage())
            );
        }
    }

    // Calculate individual totals for a bill
    @GetMapping("/totals")
    public ResponseEntity<?> getIndividualTotals(
            @RequestParam Long billId) {

        if (billId == null || billId <= 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Invalid bill ID.")
            );
        }

        List<Map<String, Object>> totals =
                calculatorService.getIndividualTotals(billId);

        return ResponseEntity.ok(totals);
    }

    // Calculate tax
    @GetMapping("/tax")
    public ResponseEntity<?> calculateTax(
            @RequestParam BigDecimal subtotal,
            @RequestParam BigDecimal taxRate) {

        if (subtotal == null || subtotal.compareTo(BigDecimal.ZERO) < 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Subtotal cannot be negative.")
            );
        }

        if (taxRate == null
                || taxRate.compareTo(BigDecimal.ZERO) < 0
                || taxRate.compareTo(new BigDecimal("100")) > 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Tax rate must be between 0 and 100.")
            );
        }

        BigDecimal taxAmount = subtotal
                .multiply(taxRate)
                .divide(new BigDecimal("100"), 2,
                        java.math.RoundingMode.HALF_UP);

        BigDecimal total = subtotal.add(taxAmount)
                .setScale(2, java.math.RoundingMode.HALF_UP);

        return ResponseEntity.ok(Map.of(
                "subtotal", subtotal.setScale(2,
                        java.math.RoundingMode.HALF_UP),
                "taxRate", taxRate,
                "taxAmount", taxAmount,
                "total", total
        ));
    }

    // Convert currency using a user-provided exchange rate
    @GetMapping("/convert")
    public ResponseEntity<?> convertCurrency(
            @RequestParam BigDecimal amount,
            @RequestParam BigDecimal exchangeRate,
            @RequestParam String fromCurrency,
            @RequestParam String toCurrency) {

        if (amount == null || amount.compareTo(BigDecimal.ZERO) < 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Amount cannot be negative.")
            );
        }

        if (exchangeRate == null
                || exchangeRate.compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Exchange rate must be greater than zero.")
            );
        }

        if (fromCurrency == null || fromCurrency.isBlank()
                || toCurrency == null || toCurrency.isBlank()) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Please provide both currencies.")
            );
        }

        BigDecimal convertedAmount = amount.multiply(exchangeRate)
                .setScale(2, java.math.RoundingMode.HALF_UP);

        return ResponseEntity.ok(Map.of(
                "amount", amount.setScale(2,
                        java.math.RoundingMode.HALF_UP),
                "exchangeRate", exchangeRate,
                "fromCurrency", fromCurrency.toUpperCase(),
                "toCurrency", toCurrency.toUpperCase(),
                "convertedAmount", convertedAmount
        ));
    }

    // Generate participant debts and suggested transfers
    @GetMapping("/debts")
    public ResponseEntity<?> generateDebts(
            @RequestParam Long billId) {

        if (billId == null || billId <= 0) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Invalid bill ID.")
            );
        }

        // Check whether the bill exists
        Integer billCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM bills WHERE id = ?",
                Integer.class,
                billId
        );

        if (billCount == null || billCount == 0) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(
                    Map.of("error", "Bill not found.")
            );
        }

        // Get every item and its assigned share total
        String itemSql = """
            SELECT bi.id, bi.item_name, bi.amount, bi.paid_by,
                   COALESCE(SUM(es.share_amount), 0) AS assigned_amount,
                   COUNT(es.id) AS share_count
            FROM bill_items bi
            LEFT JOIN expense_shares es ON bi.id = es.item_id
            WHERE bi.bill_id = ?
            GROUP BY bi.id, bi.item_name, bi.amount, bi.paid_by
            ORDER BY bi.id
            """;

        List<Map<String, Object>> items =
                jdbcTemplate.queryForList(itemSql, billId);

        if (items.isEmpty()) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "This bill has no expense items.")
            );
        }

        // Store amounts in cents to avoid floating-point errors
        Map<String, Long> paidAmounts = new TreeMap<>();
        Map<String, Long> shareAmounts = new TreeMap<>();

        // Validate every item before calculating debts
        for (Map<String, Object> item : items) {

            String itemName = String.valueOf(item.get("item_name"));

            Object payerObject = item.get("paid_by");

            if (payerObject == null || payerObject.toString().isBlank()) {
                return ResponseEntity.badRequest().body(
                        Map.of(
                                "error",
                                "Please assign a payer to every expense item.",
                                "itemName",
                                itemName
                        )
                );
            }

            String payer = payerObject.toString().trim();

            BigDecimal amount =
                    new BigDecimal(item.get("amount").toString());

            BigDecimal assignedAmount =
                    new BigDecimal(item.get("assigned_amount").toString());

            Number shareCount = (Number) item.get("share_count");

            if (shareCount.longValue() == 0) {
                return ResponseEntity.badRequest().body(
                        Map.of(
                                "error",
                                "Please assign shares to every expense item.",
                                "itemName",
                                itemName
                        )
                );
            }

            if (amount.compareTo(assignedAmount) != 0) {
                return ResponseEntity.badRequest().body(
                        Map.of(
                                "error",
                                "The assigned shares do not equal the item amount.",
                                "itemName",
                                itemName,
                                "itemAmount",
                                amount,
                                "assignedAmount",
                                assignedAmount
                        )
                );
            }

            long cents = amount
                    .movePointRight(2)
                    .longValueExact();

            paidAmounts.merge(payer, cents, Long::sum);
        }

        // Calculate each participant's total assigned share
        String shareSql = """
            SELECT es.member_name, SUM(es.share_amount) AS total_share
            FROM expense_shares es
            JOIN bill_items bi ON es.item_id = bi.id
            WHERE bi.bill_id = ?
            GROUP BY es.member_name
            """;

        List<Map<String, Object>> shareRows =
                jdbcTemplate.queryForList(shareSql, billId);

        for (Map<String, Object> row : shareRows) {

            String memberName = row.get("member_name").toString();

            BigDecimal totalShare =
                    new BigDecimal(row.get("total_share").toString());

            long cents = totalShare
                    .movePointRight(2)
                    .longValueExact();

            shareAmounts.put(memberName, cents);
        }

        // Combine all participants
        java.util.Set<String> allNames = new java.util.TreeSet<>();
        allNames.addAll(paidAmounts.keySet());
        allNames.addAll(shareAmounts.keySet());

        List<Map<String, Object>> balances = new ArrayList<>();

        List<String> debtors = new ArrayList<>();
        List<Long> debtorAmounts = new ArrayList<>();

        List<String> creditors = new ArrayList<>();
        List<Long> creditorAmounts = new ArrayList<>();

        long totalPaid = 0;
        long totalShares = 0;

        for (String name : allNames) {

            long paid = paidAmounts.getOrDefault(name, 0L);
            long share = shareAmounts.getOrDefault(name, 0L);

            long net = paid - share;

            totalPaid += paid;
            totalShares += share;

            balances.add(Map.of(
                    "participant", name,
                    "paid", BigDecimal.valueOf(paid, 2),
                    "share", BigDecimal.valueOf(share, 2),
                    "netBalance", BigDecimal.valueOf(net, 2)
            ));

            if (net < 0) {
                debtors.add(name);
                debtorAmounts.add(-net);
            } else if (net > 0) {
                creditors.add(name);
                creditorAmounts.add(net);
            }
        }

        // Ensure all payments and shares balance
        if (totalPaid != totalShares) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Total payments and total shares do not match.")
            );
        }

        // Match debtors with creditors
        List<Map<String, Object>> transfers = new ArrayList<>();

        int debtorIndex = 0;
        int creditorIndex = 0;

        while (debtorIndex < debtors.size()
                && creditorIndex < creditors.size()) {

            long transferAmount = Math.min(
                    debtorAmounts.get(debtorIndex),
                    creditorAmounts.get(creditorIndex)
            );

            transfers.add(Map.of(
                    "from", debtors.get(debtorIndex),
                    "to", creditors.get(creditorIndex),
                    "amount", BigDecimal.valueOf(transferAmount, 2)
            ));

            debtorAmounts.set(
                    debtorIndex,
                    debtorAmounts.get(debtorIndex) - transferAmount
            );

            creditorAmounts.set(
                    creditorIndex,
                    creditorAmounts.get(creditorIndex) - transferAmount
            );

            if (debtorAmounts.get(debtorIndex) == 0) {
                debtorIndex++;
            }

            if (creditorAmounts.get(creditorIndex) == 0) {
                creditorIndex++;
            }
        }

        return ResponseEntity.ok(Map.of(
                "billId", billId,
                "balances", balances,
                "transfers", transfers
        ));
    }

}