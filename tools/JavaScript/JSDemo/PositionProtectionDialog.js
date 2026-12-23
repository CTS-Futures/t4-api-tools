// PositionProtectionDialog.js - Stop loss / take profit for an open position (ORDER_LINK_POSITION_PROTECTION)
let currentProtectedPosition = null;

document.addEventListener('DOMContentLoaded', function () {
    const overlay = document.getElementById('positionProtectionOverlay');
    const closeBtn = document.querySelector('#positionProtectionOverlay .close-btn');
    const saveBtn = document.getElementById('saveProtectionBtn');
    const removeBtn = document.getElementById('removeProtectionBtn');
    const cancelBtn = document.getElementById('cancelProtectionBtn');

    if (saveBtn) saveBtn.addEventListener('click', handleProtectionSave);
    if (removeBtn) removeBtn.addEventListener('click', handleProtectionRemove);
    if (closeBtn) closeBtn.addEventListener('click', hidePositionProtectionDialog);
    if (cancelBtn) cancelBtn.addEventListener('click', hidePositionProtectionDialog);

    if (overlay) {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                hidePositionProtectionDialog();
            }
        });
    }
});

const PROTECTION_FIELDS = {
    stopLoss: { price: 'protectionStopLoss', trail: 'protectionStopLossTrail' },
    takeProfit: { price: 'protectionTakeProfit', trail: 'protectionTakeProfitTrail' }
};

// Opens the dialog for a position row, filled with the stop loss / take profit it already has.
function showPositionProtectionDialog(position) {
    const net = (position.buys ?? 0) - (position.sells ?? 0);
    if (net === 0) return;

    const client = window.client;
    const protection = client.getPositionProtection(position.accountId, position.marketId);
    const stopLoss = client.getPositionProtectionState(protection.stopLoss);
    const takeProfit = client.getPositionProtectionState(protection.takeProfit);

    currentProtectedPosition = { accountId: position.accountId, marketId: position.marketId, net, shown: { stopLoss, takeProfit } };

    const isLong = net > 0;
    document.getElementById('protectionTitle').textContent =
        `Protect ${isLong ? 'Long' : 'Short'} ${Math.abs(net)} ${position.marketId}`;
    document.getElementById('protectionHint').textContent =
        getProtectionHint(isLong, client.getPositionProtectionReferencePrice(position.marketId, net), takeProfit?.activated ?? false);
    showProtectionError(null);
    fillProtectionFields(PROTECTION_FIELDS.stopLoss, stopLoss);
    fillProtectionFields(PROTECTION_FIELDS.takeProfit, takeProfit);
    // Once its target has traded, a trailing take profit has a stop that follows the market and no target to edit.
    document.getElementById('protectionTakeProfit').disabled = takeProfit?.activated ?? false;
    document.getElementById('protectionTakeProfitLabel').textContent =
        takeProfit?.activated ? 'Take Profit (trailing stop now at):' : 'Take Profit (price):';
    document.getElementById('removeProtectionBtn').disabled = !protection.stopLoss && !protection.takeProfit;

    document.getElementById('positionProtectionOverlay').style.display = 'flex';
}

function fillProtectionFields(fields, state) {
    document.getElementById(fields.price).value = state?.price ?? '';
    document.getElementById(fields.trail).value = state?.trail ?? '';
}

function hidePositionProtectionDialog() {
    document.getElementById('positionProtectionOverlay').style.display = 'none';
    currentProtectedPosition = null;
}

// Explains what prices the dialog takes, around the price they are checked against when there is one.
function getProtectionHint(isLong, marketPrice, isTakeProfitActivated) {
    const market = marketPrice === null
        ? 'No market price yet: select this market so the prices can be checked.'
        : `Market price ${marketPrice}.`;
    const sides = isLong
        ? 'stop loss below the market, take profit above it'
        : 'stop loss above the market, take profit below it';
    const takeProfit = isTakeProfitActivated
        ? 'The take profit target has traded and it is now trailing: change its trail distance, or clear it to remove the take profit.'
        : 'A take profit with a trail distance does nothing until its price trades, then trails the market by that distance.';
    return `${market} Enter prices, not distances: ${sides}. Leave a price empty to remove that bracket. `
        + `A trail distance makes the bracket follow the market. ${takeProfit}`;
}

// Shows an error inside the dialog, or hides it when message is null.
function showProtectionError(message) {
    const error = document.getElementById('protectionError');
    if (!error) return;
    error.textContent = message ?? '';
    error.style.display = message ? '' : 'none';
}

// Reports a failed save in the dialog and the log, leaving the dialog open so the prices can be fixed.
function logProtectionError(message) {
    showProtectionError(message);
    if (window.client?.log) window.client.log(message, 'error'); else console.error(message);
}

// Reads a number field: null when empty, NaN when it isn't a number.
function readProtectionField(id) {
    const text = document.getElementById(id).value.trim();
    return text === '' ? null : parseFloat(text);
}

// Reads a bracket off the dialog. A price left as it was shown means "where the order is now": a trailing order
// may have moved since the dialog opened, and must not be moved back.
function readProtectionBracket(fields, shown, order) {
    const price = readProtectionField(fields.price);
    const trail = readProtectionField(fields.trail);

    if (shown?.activated) {
        const current = window.client.getPositionProtectionState(order);
        return trail === null || !current ? { price: null, trail: null } : { price: current.price, trail };
    }

    const isUntouched = shown && price === shown.price;
    if (!isUntouched) return { price, trail };

    // Gone since the dialog opened, e.g. the stop loss the server pulls once a take profit trails past it.
    const current = window.client.getPositionProtectionState(order);
    return current ? { price: current.price, trail } : { price: null, trail: null };
}

// Saves the brackets as entered: an empty price removes that bracket, the same as TradingView's modify position.
async function handleProtectionSave() {
    if (!currentProtectedPosition) return;

    const { accountId, marketId, net, shown } = currentProtectedPosition;
    const protection = window.client.getPositionProtection(accountId, marketId);

    // The target can trade while the dialog is open; what was typed was meant for the held order.
    const isActivatedNow = window.client.getPositionProtectionState(protection.takeProfit)?.activated ?? false;
    if (isActivatedNow && !shown.takeProfit?.activated) {
        logProtectionError('Protect position: the take profit started trailing while this was open. Close and reopen it to see where it is.');
        return;
    }

    const stopLoss = readProtectionBracket(PROTECTION_FIELDS.stopLoss, shown.stopLoss, protection.stopLoss);
    const takeProfit = readProtectionBracket(PROTECTION_FIELDS.takeProfit, shown.takeProfit, protection.takeProfit);

    const invalid = (value) => value !== null && !Number.isFinite(value);
    if ([stopLoss.price, stopLoss.trail, takeProfit.price, takeProfit.trail].some(invalid)) {
        logProtectionError('Protect position: enter valid prices, or leave a field empty for no bracket.');
        return;
    }

    const saveBtn = document.getElementById('saveProtectionBtn');
    saveBtn.disabled = true;
    try {
        await window.client.setPositionProtection(accountId, marketId, net, stopLoss.price, takeProfit.price, stopLoss.trail, takeProfit.trail);
    } catch (error) {
        logProtectionError(error.message);
        return;
    } finally {
        saveBtn.disabled = false;
    }

    hidePositionProtectionDialog();
}

async function handleProtectionRemove() {
    if (!currentProtectedPosition) return;

    const { accountId, marketId, net } = currentProtectedPosition;
    try {
        await window.client.setPositionProtection(accountId, marketId, net, null, null);
    } catch (error) {
        logProtectionError(error.message);
        return;
    }

    hidePositionProtectionDialog();
}

window.showPositionProtectionDialog = showPositionProtectionDialog;
window.hidePositionProtectionDialog = hidePositionProtectionDialog;
