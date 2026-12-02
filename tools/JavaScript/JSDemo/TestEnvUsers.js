/**
 * Test-environment user picker.
 *
 * Only active when config.js defines T4_CONFIG.testEnvironment = { name, users: [{ label, firm, userName, password }] }.
 * The isolated Kubernetes test environments (SoftwareFactory env.sh) generate that block from the users they
 * seeded into the environment's own database. A normal config.js has no such block, so nothing changes.
 *
 * Adds a drop-down next to the Connect button; the selected user's credentials are applied to the client
 * config just before it connects (see applyTestEnvUser() in DemoPage.js connect()).
 */
(function () {
    const env = (typeof T4_CONFIG !== 'undefined') ? T4_CONFIG.testEnvironment : null;
    if (!env || !Array.isArray(env.users) || env.users.length === 0) {
        window.applyTestEnvUser = () => {};
        return;
    }

    let selected = env.users[0];

    window.applyTestEnvUser = (client) => {
        Object.assign(client.config, {
            firm: selected.firm, userName: selected.userName, password: selected.password, apiKey: undefined
        });
    };

    window.addEventListener('DOMContentLoaded', () => {
        const connectBtn = document.getElementById('connectBtn');
        if (!connectBtn) return;

        const select = document.createElement('select');
        select.id = 'testEnvUser';
        select.title = 'Users seeded in this test environment' + (env.name ? ` (${env.name})` : '');
        env.users.forEach((u, i) => {
            const opt = document.createElement('option');
            opt.value = String(i);
            opt.textContent = u.label || `${u.firm} / ${u.userName}`;
            select.appendChild(opt);
        });
        select.addEventListener('change', () => {
            selected = env.users[parseInt(select.value, 10)];
            if (typeof window.onTestEnvUserChanged === 'function') window.onTestEnvUserChanged();
        });
        connectBtn.parentNode.insertBefore(select, connectBtn);

        if (env.name) {
            const badge = document.createElement('span');
            badge.textContent = `TEST ENV: ${env.name}`;
            badge.style.cssText = 'margin-right:8px;padding:2px 6px;border-radius:4px;background:#fde68a;color:#78350f;font-size:12px;font-weight:bold';
            select.parentNode.insertBefore(badge, select);
        }
    });
})();
