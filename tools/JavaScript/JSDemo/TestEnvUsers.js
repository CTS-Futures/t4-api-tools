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
        window.testEnvActive = false;   // no testEnvironment in config.js: leave the page exactly as it was
        return;
    }

    let selected = env.users[0];
    window.testEnvActive = true;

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
            badge.style.cssText = 'margin-right:8px;padding:2px 6px;border-radius:4px;background:#fde68a;color:#78350f;font-size:12px;font-weight:bold;cursor:pointer';
            badge.title = 'Click to show what is running in this environment';
            select.parentNode.insertBefore(badge, select);
            showRunningVersions(badge);
        }
    });
    // What is running: environment.json (written by env.sh next to config.js) lists each service's branch and commit,
    // and which ones are under test (not on their default branch). Shown in a panel toggled from the badge.
    async function showRunningVersions(badge) {
        let info;
        try {
            const r = await fetch('environment.json', { cache: 'no-store' });
            if (!r.ok) return;
            info = await r.json();
        } catch (e) { return; }

        const under = info.underTest || [];
        if (under.length) {
            badge.textContent += ` • UNDER TEST: ${under.length}`;
            badge.style.background = '#fca5a5'; badge.style.color = '#7f1d1d';
        }

        const panel = document.createElement('div');
        panel.hidden = true;
        panel.style.cssText = 'margin:6px 0;padding:8px;border:1px solid #d1d5db;border-radius:6px;background:#fffbeb;font-size:12px';
        const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const services = info.services || [];
        const table = (list, withDefault) => list.length
            ? `<table style="border-collapse:collapse;margin-top:4px"><thead><tr style="text-align:left"><th style="padding-right:14px">Service</th>` +
              `<th style="padding-right:14px">Branch</th><th style="padding-right:14px">Commit</th>${withDefault ? '<th>Default branch</th>' : ''}</tr></thead><tbody>` +
              list.map((x) => `<tr><td style="padding-right:14px">${esc(x.service)}</td><td style="padding-right:14px">${esc(x.ref)}</td>` +
                  `<td style="padding-right:14px"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.shortCommit)}</a></td>` +
                  (withDefault ? `<td>${esc(x.defaultRef)}</td>` : '') + '</tr>').join('') + '</tbody></table>'
            : '<div style="margin-top:4px"><i>none</i></div>';
        const section = (title, list, open, withDefault, style) =>
            `<details ${open ? 'open' : ''} style="margin-top:6px;${style}"><summary style="cursor:pointer;font-weight:bold">${title} (${list.length})</summary>${table(list, withDefault)}</details>`;
        const test = services.filter((x) => x.underTest), dflt = services.filter((x) => !x.underTest);
        panel.innerHTML = `<div><b>Environment ${esc(info.environment)}</b> &mdash; created ${esc(info.createdUtc)}</div>` +
            section('Services under test', test, true, true, 'background:#fecaca;padding:4px 6px;border-radius:4px') +
            section('Services on their default branch', dflt, false, false, '');
        const header = document.querySelector('.connection-header');
        if (header && header.parentNode) header.parentNode.insertBefore(panel, header.nextSibling);
        badge.addEventListener('click', () => { panel.hidden = !panel.hidden; });
        if (under.length) panel.hidden = false;   // services under test are always visible on first load
    }
})();
