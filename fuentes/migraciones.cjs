const test = require('node:test'),
  assert = require('node:assert/strict');
const { Recovery, Sync, Schema, CryptoVaultEngine } = require('./nucleo.cjs');
const password = 'Ejemplo de prueba sin datos privados';
function old() {
  return {
    categories: [{ id: 'food', name: 'Comida', type: 'expense' }],
    transactions: [
      { id: 'a', category: 'food', concept: 'Pan', date: '2024-01-02', type: 'expense', amount: 3.21 },
    ],
  };
}
test('Ruta explícita de migración, sin alterar la fuente y repetible', () => {
  const db = old(),
    original = structuredClone(db);
  assert.equal(Schema.route(db).length, 2);
  const next = Schema.migrate(db);
  assert.deepEqual(db, original);
  assert.deepEqual(Schema.migrate(next), next);
  assert.equal(Schema.route({ ...db, plus: next.plus }).length, 1);
  assert.equal(Schema.route(next).length, 0);
});
test('Importes y metadatos de una copia antigua sin huella', async () => {
  const raw = await CryptoVaultEngine.encrypt(old(), password);
  const preview = await Recovery.inspect(raw, password);
  assert.equal(preview.db.transactions[0].amount, 3.21);
  assert.equal(preview.origin, 1);
  assert.equal(preview.db.schemaVersion, 3);
  assert.equal(preview.matched, false);
  assert.equal(preview.digest, await Sync.hash(raw));
  assert.deepEqual(preview.warnings, []);
});
test('Comparación por identificador', () => {
  const x = old().transactions;
  assert.deepEqual(Recovery.changes([...x, { id: 'b' }], [{ ...x[0], amount: 1 }, { id: 'c' }]), {
    added: 1,
    removed: 1,
    changed: 1,
  });
});
test('Huella diferente y contenido cifrado alterado', async () => {
  const raw = await CryptoVaultEngine.encrypt(old(), password);
  const o = JSON.parse(raw);
  o.ciphertext[0] ^= 1;
  const bad = JSON.stringify(o);
  await assert.rejects(Recovery.inspect(bad, password, await Sync.hash(raw)), /huella/);
  await assert.rejects(Recovery.inspect(bad, password), /dañada/);
});
test('Una copia autenticada con versión futura o identificadores duplicados se rechaza', async () => {
  const db = old();
  db.transactions.push({ ...db.transactions[0] });
  await assert.rejects(
    Recovery.inspect(await CryptoVaultEngine.encrypt(db, password), password),
    /duplicado/,
  );
  await assert.rejects(
    Recovery.inspect(
      await CryptoVaultEngine.encrypt({ ...old(), schemaVersion: 99 }, password),
      password,
    ),
    /incompatible/,
  );
});
