
// =====================================
// 1. Global data
// =====================================

let currentBills = [];
let shareRows = [];
let participants = [];

// =====================================
// 2. Switch between pages
// =====================================

function showPage(pageName) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.add("hidden");
    });

    const page = document.getElementById(pageName);

    if (page) {
        page.classList.remove("hidden");
    }

    const title = document.getElementById("page-title");

    if (title) {
        title.textContent =
            pageName.charAt(0).toUpperCase() + pageName.slice(1);
    }

    if (pageName === "bills" || pageName === "settlement") {
        loadBills();
    }

    if (pageName === "participants") {
        loadParticipants();
    }

    if (pageName === "settlement") {
        loadParticipants();
    }
}
// =====================================
// 3. Create a new bill
// =====================================

async function createBill() {
    const title = document.getElementById("bill-title").value.trim();
    const currency = document.getElementById("bill-currency").value;
    const result = document.getElementById("create-bill-result");

    if (!title) {
        result.textContent = "Please enter a bill name.";
        return;
    }

    result.textContent = "Creating bill...";

    try {
        const response = await fetch("/api/bills", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                title: title,
                currency: currency
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to create bill.");
        }

        result.textContent = "Bill created successfully!";

        document.getElementById("bill-title").value = "";

        await loadBills();

    } catch (error) {
        result.textContent = "Error: " + error.message;
        console.error(error);
    }
}

// =====================================
// 4. Load all bills
// =====================================

async function loadBills() {
    try {
        const response = await fetch("/api/bills");

        if (!response.ok) {
            throw new Error("Could not load bills.");
        }

        currentBills = await response.json();

        const billList = document.getElementById("bill-list");

        if (billList) {
            billList.replaceChildren();

            currentBills.forEach(bill => {
                const li = document.createElement("li");

                li.textContent =
                    `${bill.title} - ${bill.currency} ${Number(bill.amount).toFixed(2)}`;

                billList.appendChild(li);
            });
        }

        const billSelects = [
            document.getElementById("selected-bill"),
            document.getElementById("share-bill"),
            document.getElementById("total-bill")
        ];

        billSelects.forEach(select => {
            if (!select) return;

            const previousValue = select.value;

            select.replaceChildren();

            const defaultOption = document.createElement("option");
            defaultOption.value = "";
            defaultOption.textContent = "Select a bill";
            select.appendChild(defaultOption);

            currentBills.forEach(bill => {
                const option = document.createElement("option");
                option.value = bill.id;
                option.textContent = `${bill.title} (${bill.currency})`;
                select.appendChild(option);
            });

            if (currentBills.some(bill =>
                String(bill.id) === previousValue
            )) {
                select.value = previousValue;
            }
        });

        const dashboardBills = document.getElementById("dashboard-bills");

        if (dashboardBills) {
            dashboardBills.textContent = currentBills.length;
        }

        const dashboardTotal = document.getElementById("dashboard-total");

        if (dashboardTotal) {
            const total = currentBills.reduce(
                (sum, bill) => sum + Number(bill.amount),
                0
            );

            dashboardTotal.textContent = "$" + total.toFixed(2);
        }

    } catch (error) {
        console.error("Load bills error:", error);
    }
}

// =====================================
// 5. Add a receipt item
// =====================================

async function addItem() {
    const billId = document.getElementById("selected-bill").value;
    const itemName = document.getElementById("item-name").value.trim();
    const amount = document.getElementById("item-amount").value;
    const paidBy = document.getElementById("item-paid-by").value;

    const result = document.getElementById("add-item-result");

    if (!billId || !itemName || !amount || !paidBy) {
        result.textContent = "Please complete all fields.";
        return;
    }

    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        result.textContent = "Please enter a valid amount.";
        return;
    }

    result.textContent = "Adding item...";

    try {
        const response = await fetch(`/api/bills/${billId}/items`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                itemName: itemName,
                amount: Number(amount),
                paidBy: paidBy
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to add item.");
        }

        result.textContent = "Item added successfully!";

        document.getElementById("item-name").value = "";
        document.getElementById("item-amount").value = "";
        document.getElementById("item-paid-by").value = "";

        await loadItems();
        await loadBills();

    } catch (error) {
        result.textContent = "Error: " + error.message;
        console.error(error);
    }
}
// =====================================
// 6. Load receipt items
// =====================================

async function loadItems() {
    const billId = document.getElementById("selected-bill").value;
    const itemList = document.getElementById("item-list");

    itemList.replaceChildren();

    if (!billId) {
        itemList.textContent = "Please select a bill.";
        return;
    }

    try {
        const response = await fetch(`/api/bills/${billId}/items`);

        if (!response.ok) {
            throw new Error("Could not load receipt items.");
        }

        const items = await response.json();

        if (items.length === 0) {
            itemList.textContent = "No receipt items yet.";
        }

        items.forEach(item => {
            const li = document.createElement("li");

            const itemName = item.itemName || item.item_name;
            const paidBy = item.paidBy || item.paid_by || "Not assigned";

            li.textContent =
                `${itemName} - $${Number(item.amount).toFixed(2)} (Paid by: ${paidBy})`;

            itemList.appendChild(li);
        });

        if (document.getElementById("share-bill").value === billId) {
            updateShareItemOptions(items);
        }

    } catch (error) {
        itemList.textContent = "Error: " + error.message;
        console.error(error);
    }
}

// =====================================
// 7. Load items for expense sharing
// =====================================

async function loadShareItems() {
    const billId = document.getElementById("share-bill").value;
    const itemSelect = document.getElementById("share-item");

    itemSelect.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Select an item";
    itemSelect.appendChild(defaultOption);

    if (!billId) return;

    try {
        const response = await fetch(`/api/bills/${billId}/items`);

        if (!response.ok) {
            throw new Error("Could not load items.");
        }

        const items = await response.json();
        updateShareItemOptions(items);

    } catch (error) {
        console.error(error);
    }
}

function updateShareItemOptions(items) {
    const itemSelect = document.getElementById("share-item");
    const previousValue = itemSelect.value;

    itemSelect.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Select an item";
    itemSelect.appendChild(defaultOption);

    items.forEach(item => {
        const option = document.createElement("option");
        option.value = item.id;

        option.textContent =
            `${item.itemName || item.item_name} - $${Number(item.amount).toFixed(2)}`;

        itemSelect.appendChild(option);
    });

    if (items.some(item => String(item.id) === previousValue)) {
        itemSelect.value = previousValue;
    }
}

// =====================================
// Participant Management
// =====================================

// Load all global participants
async function loadParticipants() {
    const participantList =
        document.getElementById("participant-list");

    const participantSelect =
        document.getElementById("member-name");

    const payerSelect =
        document.getElementById("item-paid-by");

    try {
        const response = await fetch("/api/participants");

        if (!response.ok) {
            throw new Error("Could not load participants.");
        }

        participants = await response.json();

        // Update participant list
        if (participantList) {
            participantList.replaceChildren();

            if (participants.length === 0) {
                participantList.textContent = "No participants yet.";
            }

            participants.forEach(participant => {
                const li = document.createElement("li");

                const name = document.createElement("span");
                name.textContent = participant.name + " ";

                const deleteButton = document.createElement("button");
                deleteButton.textContent = "Delete";

                deleteButton.onclick = () => {
                    deleteParticipant(participant.id);
                };

                li.append(name, deleteButton);
                participantList.appendChild(li);
            });
        }

        // Update settlement participant dropdown
        if (participantSelect) {
            const previousValue = participantSelect.value;

            participantSelect.replaceChildren();

            const defaultOption = document.createElement("option");
            defaultOption.value = "";
            defaultOption.textContent = "Select a participant";
            participantSelect.appendChild(defaultOption);

            participants.forEach(participant => {
                const option = document.createElement("option");
                option.value = participant.name;
                option.textContent = participant.name;

                participantSelect.appendChild(option);
            });

            if (participants.some(
                participant => participant.name === previousValue
            )) {
                participantSelect.value = previousValue;
            }
        }

        // Update Paid By dropdown
        if (payerSelect) {
            const previousValue = payerSelect.value;

            payerSelect.replaceChildren();

            const defaultOption = document.createElement("option");
            defaultOption.value = "";
            defaultOption.textContent = "Select who paid";
            payerSelect.appendChild(defaultOption);

            participants.forEach(participant => {
                const option = document.createElement("option");
                option.value = participant.name;
                option.textContent = participant.name;
                payerSelect.appendChild(option);
            });

            if (participants.some(
                participant => participant.name === previousValue
            )) {
                payerSelect.value = previousValue;
            }
        }

    } catch (error) {
        console.error("Load participants error:", error);

        if (participantList) {
            participantList.textContent =
                "Error loading participants: " + error.message;
        }
    }
}


// Add a new global participant
async function addParticipant() {
    const input = document.getElementById("new-participant-name");
    const result = document.getElementById("participant-result");

    const name = input.value.trim();

    if (!name) {
        result.textContent = "Please enter a participant name.";
        return;
    }

    result.textContent = "Adding participant...";

    try {
        const response = await fetch("/api/participants", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: name
            })
        });

        if (!response.ok) {
            throw new Error(
                "Could not add participant. The name may already exist."
            );
        }

        input.value = "";
        result.textContent = "Participant added successfully!";

        await loadParticipants();

    } catch (error) {
        result.textContent = "Error: " + error.message;
        console.error(error);
    }
}


// Delete a global participant
async function deleteParticipant(id) {
    const confirmed = confirm(
        "Are you sure you want to delete this participant?"
    );

    if (!confirmed) {
        return;
    }

    const result = document.getElementById("participant-result");

    try {
        const response = await fetch(`/api/participants/${id}`, {
            method: "DELETE"
        });

        if (!response.ok) {
            throw new Error(
                "Could not delete participant. They may have existing expense records."
            );
        }

        result.textContent = "Participant deleted successfully!";

        await loadParticipants();

    } catch (error) {
        result.textContent = "Error: " + error.message;
        console.error(error);
    }
}

// =====================================
// 8. Add member share
// =====================================

function addShareRow() {
    const memberName =
        document.getElementById("member-name").value.trim();

    const shareAmount =
        document.getElementById("share-amount").value;

    const result = document.getElementById("share-result");

    if (!memberName || shareAmount === "") {
        result.textContent = "Please enter member name and amount.";
        return;
    }

    const amount = Number(shareAmount);

    if (!Number.isFinite(amount) || amount < 0) {
        result.textContent = "Please enter a valid share amount.";
        return;
    }

    if (shareRows.some(row =>
        row.memberName.toLowerCase() === memberName.toLowerCase()
    )) {
        result.textContent = "This member has already been added.";
        return;
    }

    shareRows.push({
        memberName: memberName,
        shareAmount: amount.toFixed(2)
    });

    document.getElementById("member-name").value = "";
    document.getElementById("share-amount").value = "";

    renderShareRows();
}

function renderShareRows() {
    const shareList = document.getElementById("share-list");

    shareList.replaceChildren();

    shareRows.forEach((row, index) => {
        const li = document.createElement("li");

        li.textContent =
            `${row.memberName}: $${Number(row.shareAmount).toFixed(2)} `;

        const removeButton = document.createElement("button");
        removeButton.textContent = "Remove";

        removeButton.onclick = () => {
            shareRows.splice(index, 1);
            renderShareRows();
        };

        li.appendChild(removeButton);
        shareList.appendChild(li);
    });
}

// =====================================
// 9. Save expense shares
// =====================================

async function saveShares() {
    const itemId = document.getElementById("share-item").value;
    const result = document.getElementById("share-result");

    if (!itemId) {
        result.textContent = "Please select a receipt item.";
        return;
    }

    if (shareRows.length === 0) {
        result.textContent = "Please add at least one member.";
        return;
    }

    result.textContent = "Saving shares...";

    try {
        const response = await fetch(`/api/items/${itemId}/shares`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                shares: shareRows
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to save shares.");
        }

        result.textContent = "Shares saved successfully!";

        shareRows = [];
        renderShareRows();

    } catch (error) {
        result.textContent = "Error: " + error.message;
        console.error(error);
    }
}

// =====================================
// 10. Calculate individual totals
// =====================================

async function loadTotals() {
    const billId = document.getElementById("total-bill").value;
    const totalList = document.getElementById("total-list");

    totalList.replaceChildren();

    if (!billId) {
        totalList.textContent = "Please select a bill.";
        return;
    }

    try {
        const response = await fetch(
            `/api/calculator/totals?billId=${billId}`
        );

        if (!response.ok) {
            throw new Error("Could not calculate totals.");
        }

        const totals = await response.json();

        if (totals.length === 0) {
            totalList.textContent = "No assigned expenses yet.";
            return;
        }

        totals.forEach(member => {
            const li = document.createElement("li");

            const name = member.memberName || member.member_name;
            const amount = member.totalAmount ?? member.total_amount;

            li.textContent = `${name}: $${Number(amount).toFixed(2)}`;

            totalList.appendChild(li);
        });

    } catch (error) {
        totalList.textContent = "Error: " + error.message;
        console.error(error);
    }
}

// =====================================
// 11. Equal split calculator
// =====================================

async function calculateSplit() {
    const amount = document.getElementById("bill-amount").value;
    const people = document.getElementById("people-count").value;
    const resultDiv = document.getElementById("split-result");

    if (amount === "" || people === "") {
        resultDiv.textContent =
            "Please enter the bill amount and number of people.";
        return;
    }

    if (Number(amount) <= 0 ||
        Number(people) <= 0 ||
        !Number.isInteger(Number(people))) {
        resultDiv.textContent =
            "Please enter a valid amount and number of people.";
        return;
    }

    resultDiv.textContent = "Calculating...";

    try {
        const response = await fetch(
            `/api/calculator/split?amount=${encodeURIComponent(amount)}&people=${encodeURIComponent(people)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Calculation failed.");
        }

        resultDiv.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = "Calculation Result";

        const total = document.createElement("p");
        total.textContent =
            `Total Amount: $${Number(data.totalAmount).toFixed(2)}`;

        const count = document.createElement("p");
        count.textContent =
            `Number of People: ${data.numberOfPeople}`;

        const each = document.createElement("h2");
        each.textContent =
            `Each Person Pays: $${Number(data.eachPersonPays).toFixed(2)}`;

        resultDiv.append(heading, total, count, each);

    } catch (error) {
        resultDiv.textContent = "Error: " + error.message;
        console.error(error);
    }
}

// =====================================
// 12. Tax Calculator
// =====================================

async function calculateTax() {
    const subtotal = document.getElementById("tax-subtotal").value;
    const taxRate = document.getElementById("tax-rate").value;
    const resultDiv = document.getElementById("tax-result");

    if (subtotal === "" || taxRate === "") {
        resultDiv.textContent =
            "Please enter the subtotal and tax rate.";
        return;
    }

    if (
        !Number.isFinite(Number(subtotal)) ||
        Number(subtotal) < 0 ||
        !Number.isFinite(Number(taxRate)) ||
        Number(taxRate) < 0 ||
        Number(taxRate) > 100
    ) {
        resultDiv.textContent =
            "Please enter a valid subtotal and tax rate (0-100%).";
        return;
    }

    resultDiv.textContent = "Calculating tax...";

    try {
        const response = await fetch(
            `/api/calculator/tax?subtotal=${encodeURIComponent(subtotal)}&taxRate=${encodeURIComponent(taxRate)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Tax calculation failed.");
        }

        resultDiv.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = "Tax Calculation Result";

        const subtotalText = document.createElement("p");
        subtotalText.textContent =
            `Subtotal: $${Number(data.subtotal).toFixed(2)}`;

        const rateText = document.createElement("p");
        rateText.textContent =
            `Tax Rate: ${Number(data.taxRate)}%`;

        const taxText = document.createElement("p");
        taxText.textContent =
            `Tax Amount: $${Number(data.taxAmount).toFixed(2)}`;

        const totalText = document.createElement("h2");
        totalText.textContent =
            `Total: $${Number(data.total).toFixed(2)}`;

        resultDiv.append(
            heading,
            subtotalText,
            rateText,
            taxText,
            totalText
        );

    } catch (error) {
        resultDiv.textContent = "Error: " + error.message;
        console.error("Tax calculation error:", error);
    }
}


// =====================================
// 13. Currency Conversion
// =====================================

async function convertCurrency() {
    const amount = document.getElementById("convert-amount").value;
    const fromCurrency = document.getElementById("from-currency").value;
    const toCurrency = document.getElementById("to-currency").value;
    const exchangeRate = document.getElementById("exchange-rate").value;

    const resultDiv = document.getElementById("conversion-result");

    if (amount === "" || exchangeRate === "") {
        resultDiv.textContent =
            "Please enter the amount and exchange rate.";
        return;
    }

    if (
        !Number.isFinite(Number(amount)) ||
        Number(amount) < 0 ||
        !Number.isFinite(Number(exchangeRate)) ||
        Number(exchangeRate) <= 0
    ) {
        resultDiv.textContent =
            "Please enter a valid amount and exchange rate.";
        return;
    }

    if (fromCurrency === toCurrency) {
        resultDiv.textContent =
            "Please select two different currencies.";
        return;
    }

    resultDiv.textContent = "Converting...";

    try {
        const response = await fetch(
            `/api/calculator/convert?amount=${encodeURIComponent(amount)}&exchangeRate=${encodeURIComponent(exchangeRate)}&fromCurrency=${encodeURIComponent(fromCurrency)}&toCurrency=${encodeURIComponent(toCurrency)}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Currency conversion failed.");
        }

        resultDiv.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = "Conversion Result";

        const original = document.createElement("p");
        original.textContent =
            `Original Amount: ${data.amount} ${data.fromCurrency}`;

        const rate = document.createElement("p");
        rate.textContent =
            `Exchange Rate: 1 ${data.fromCurrency} = ${data.exchangeRate} ${data.toCurrency}`;

        const converted = document.createElement("h2");
        converted.textContent =
            `Converted Amount: ${Number(data.convertedAmount).toFixed(2)} ${data.toCurrency}`;

        resultDiv.append(heading, original, rate, converted);

    } catch (error) {
        resultDiv.textContent = "Error: " + error.message;
        console.error("Currency conversion error:", error);
    }
}
// =====================================
// 14. Initialize page
// =====================================

document.addEventListener("DOMContentLoaded", () => {
    loadBills();
    loadParticipants();

    document.getElementById("selected-bill")
        ?.addEventListener("change", loadItems);

    document.getElementById("share-bill")
        ?.addEventListener("change", () => {
            shareRows = [];
            renderShareRows();
            loadShareItems();
        });

    document.getElementById("share-item")
        ?.addEventListener("change", () => {
            shareRows = [];
            renderShareRows();
        });
});

async function loadDebts() {
    const billId = document.getElementById("total-bill").value;
    const result = document.getElementById("debt-result");

    if (!billId) {
        result.textContent = "Please select a bill first.";
        return;
    }

    result.textContent = "Calculating debts...";

    try {
        const response = await fetch(
            `/api/calculator/debts?billId=${billId}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to calculate debts.");
        }

        result.replaceChildren();

        // Display individual balances
        const balanceTitle = document.createElement("h4");
        balanceTitle.textContent = "Individual Balances";
        result.appendChild(balanceTitle);

        const balanceTable = document.createElement("table");

        balanceTable.innerHTML = `
            <thead>
                <tr>
                    <th>Participant</th>
                    <th>Paid</th>
                    <th>Share</th>
                    <th>Net Balance</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;

        const balanceBody = balanceTable.querySelector("tbody");

        data.balances.forEach(person => {
            const row = document.createElement("tr");

            const values = [
                person.participant,
                `$${Number(person.paid).toFixed(2)}`,
                `$${Number(person.share).toFixed(2)}`,
                `${Number(person.netBalance) >= 0 ? "+" : "-"}$${Math.abs(Number(person.netBalance)).toFixed(2)}`
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            balanceBody.appendChild(row);
        });

        result.appendChild(balanceTable);

        // Display suggested transfers
        const transferTitle = document.createElement("h4");
        transferTitle.textContent = "Suggested Transfers";
        result.appendChild(transferTitle);

        if (data.transfers.length === 0) {
            const message = document.createElement("p");
            message.textContent = "Everyone is settled. No transfers needed.";
            result.appendChild(message);
        } else {
            const transferList = document.createElement("ul");

            let totalTransfers = 0;

            data.transfers.forEach(transfer => {
                const amount = Number(transfer.amount);
                totalTransfers += amount;

                const item = document.createElement("li");
                item.textContent =
                    `${transfer.from} → ${transfer.to}: $${amount.toFixed(2)}`;

                transferList.appendChild(item);
            });

            result.appendChild(transferList);

            const total = document.createElement("p");
            total.textContent =
                `Total Transfers: $${totalTransfers.toFixed(2)}`;

            result.appendChild(total);
        }

    } catch (error) {
        result.textContent = error.message;
    }
}
async function loadExpenseDetails() {
    const billId = document.getElementById("total-bill").value;
    const resultDiv = document.getElementById("expense-details-result");

    if (!billId) {
        resultDiv.innerHTML = "<p>Please select a bill first.</p>";
        return;
    }

    try {
        const response = await fetch(`/api/bills/${billId}/details`);
        const data = await response.json();

        if (!response.ok) {
            resultDiv.innerHTML =
                `<p>${data.error || "Failed to load expense details."}</p>`;
            return;
        }

        let html = `
            <h4>${data.bill.title}</h4>
            <p>
                Bill Total: ${data.bill.currency} ${Number(data.bill.amount).toFixed(2)}
            </p>
            <p>
                Total Item Amount: ${Number(data.totalItemAmount).toFixed(2)}
            </p>
            <p>
                Total Assigned Amount: ${Number(data.totalAssignedAmount).toFixed(2)}
            </p>

            <h4>Receipt Items</h4>
            <table>
                <thead>
                    <tr>
                        <th>Item</th>
                        <th>Amount</th>
                        <th>Paid By</th>
                        <th>Assigned</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
        `;

        data.items.forEach(item => {
            html += `
                <tr>
                    <td>${item.itemName}</td>
                    <td>${Number(item.amount).toFixed(2)}</td>
                    <td>${item.paidBy || "Not specified"}</td>
                    <td>${Number(item.assignedAmount).toFixed(2)}</td>
                    <td>${item.fullyAssigned ? "Fully Assigned" : "Incomplete"}</td>
                </tr>
                <tr>
                    <td colspan="5">
                        <strong>Participant Shares:</strong>
                        ${item.shares.map(share =>
                `${share.participant}: ${Number(share.shareAmount).toFixed(2)}`
            ).join(" | ")}
                    </td>
                </tr>
            `;
        });

        html += `
                </tbody>
            </table>
        `;

        resultDiv.innerHTML = html;

    } catch (error) {
        console.error("Error loading expense details:", error);
        resultDiv.innerHTML = "<p>Error loading expense details.</p>";
    }
}