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

// Opens the dialog for a position row, filled with the stop loss / take profit it already has.
function showPositionProtectionDialog(position) {
    const net = (position.buys ?? 0) - (position.sells ?? 0);
    if (net === 0) return;

    currentProtectedPosition = { accountId: position.accountId, marketId: position.marketId, net };

    const client = window.client;
    const protection = client.getPositionProtection(position.accountId, position.marketId);
    const stopLoss = client.getPositionProtectionPrice(protection.stopLoss);
    const takeProfit = client.getPositionProtectionPrice(protection.takeProfit);

    const isLong = net > 0;
    document.getElementById('protectionTitle').textContent =
        `Protect ${isLong ? 'Long' : 'Short'} ${Math.abs(net)} ${position.marketId}`;
    document.getElementById('protectionHint').textContent = isLong
        ? 'Stop loss below the market, take profit above it. Leave a field empty to remove that bracket.'
        : 'Stop loss above the market, take profit below it. Leave a field empty to remove that bracket.';
    document.getElementById('protectionStopLoss').value = stopLoss ?? '';
    document.getElementById('protectionTakeProfit').value = takeProfit ?? '';
    document.getElementById('removeProtectionBtn').disabled = !protection.stopLoss && !protection.takeProfit;

    document.getElementById('positionProtectionOverlay').style.display = 'flex';
}

function hidePositionProtectionDialog() {
    document.getElementById('positionProtectionOverlay').style.display = 'none';
    currentProtectedPosition = null;
}

function logProtectionError(message) {
    if (window.client?.log) window.client.log(message, 'error'); else console.error(message);
}

// Saves the brackets as entered: an empty field removes that bracket, the same as TradingView's modify position.
async function handleProtectionSave() {
    if (!currentProtectedPosition) return;

    const parsePrice = (id) => {
        const text = document.getElementById(id).value.trim();
        return text === '' ? null : parseFloat(text);
    };
    const stopLoss = parsePrice('protectionStopLoss');
    const takeProfit = parsePrice('protectionTakeProfit');

    const invalid = (value) => value !== null && !Number.isFinite(value);
    if (invalid(stopLoss) || invalid(takeProfit)) {
        logProtectionError('Protect position: enter valid prices, or leave a field empty for no bracket.');
        return;
    }

    const { accountId, marketId, net } = currentProtectedPosition;
    try {
        await window.client.setPositionProtection(accountId, marketId, net, stopLoss, takeProfit);
    } catch (error) {
        logProtectionError(error.message);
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
    }

    hidePositionProtectionDialog();
}

window.showPositionProtectionDialog = showPositionProtectionDialog;
window.hidePositionProtectionDialog = hidePositionProtectionDialog;
