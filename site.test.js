// Elixir site checks — labels on the surface, fail-closed reads, no invented numbers.
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
let pass = 0, fail = 0;
function t(name, ok) { if (ok) { pass++; } else { fail++; console.log('FAIL:', name); } }
t('title Elixir', html.includes('<title>Elixir'));
t('Built by Shaddai', html.includes('Built by Shaddai'));
t('LIVE label', html.includes('LIVE read'));
t('SNAPSHOT label', html.includes('SNAPSHOT'));
t('SIM label', html.includes('>SIM<'));
t('PROPOSAL explained', html.includes('PROPOSAL'));
t('fail-closed UNKNOWN default', html.includes('id="chainId">UNKNOWN') && html.includes('id="blockNum">UNKNOWN'));
t('RPC endpoint', html.includes('https://rpc.elysium.kinetiq.xyz'));
t('eth_chainId read', html.includes('eth_chainId'));
t('eth_getCode read', html.includes('eth_getCode'));
t('Eli ninth agent', html.includes('Eli — governor of Elixir Tech') && html.includes('Ninth agent'));
t('test counts dated', html.includes('468 checks') && html.includes('2026-12-01'));
t('snapshot block named', html.includes('14794725'));
t('no custody claim', html.includes('No keys') && html.includes('No custody') && html.includes('No signing'));
t('dashboard link', html.includes('href="dashboard/"'));
t('no guaranteed returns', !/guaranteed|risk-free|100% safe/i.test(html));
console.log(`site tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
