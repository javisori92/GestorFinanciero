const test = require('node:test');
const assert = require('node:assert/strict');
const { createSync, Conflict } = require('./nucleo.cjs');
const memory = require('./memoria.cjs');
test('Dos sesiones compiten y solo la primera confirma', async () => {
  const S = createSync(memory()),
    a = new S(),
    b = new S();
  const results = await Promise.allSettled([
    a.write('uno', null, async () => {}),
    b.write('dos', null, async () => {}),
  ]);
  assert.equal(results[0].value.local, true);
  assert.ok(results[1].reason instanceof Conflict);
  assert.equal(await S.read(), 'uno');
});
test('Copia grande y eliminación del registro reemplazado', async () => {
  const io = memory(),
    S = createSync(io),
    data = 'x'.repeat(2000001);
  const key = await S.store(data, null);
  assert.match(key, /^idb:/);
  assert.equal(await S.read(), data);
  await S.store('nuevo', key);
  assert.equal(await io.read(key), undefined);
  assert.equal(await S.read(), 'nuevo');
});
test('La pérdida de acceso al índice limpia la copia provisional', async () => {
  const io = memory(),
    S = createSync(io);
  let key;
  io.set = (k, v) => {
    key = v;
    return false;
  };
  await assert.rejects(S.store('datos', null), /no disponible/);
  assert.match(key, /^idb:/);
  assert.equal(await io.read(key), undefined);
});
test('Cambio externo antes de confirmar cancela el archivo temporal', async () => {
  const io = memory(),
    S = createSync(io),
    file = { data: 'antes' };
  let aborted = false;
  io.begin = async () => ({
    async write() {
      file.data = 'externo';
    },
    async abort() {
      aborted = true;
    },
  });
  await assert.rejects(S.writeFile(file, 'nuevo', await S.fileHash(file)), Conflict);
  assert.ok(aborted);
  assert.equal(file.data, 'externo');
});
test('El archivo puede guardarse si no hay espacio local', async () => {
  const io = memory(),
    S = createSync(io),
    sync = new S(),
    f = { data: 'previo' };
  sync.file = await S.fileHash(f);
  io.set = () => false;
  assert.deepEqual(await sync.write('nuevo', f, async () => {}), { local: false, file: true });
  assert.equal(f.data, 'nuevo');
});
test('Si fallan ambos destinos se entrega una copia de emergencia', async () => {
  const io = memory(),
    S = createSync(io),
    sync = new S(),
    f = { data: 'anterior' },
    copies = [];
  sync.file = await S.fileHash(f);
  io.set = () => false;
  io.begin = async () => {
    throw Error('Sin permiso');
  };
  assert.deepEqual(await sync.write('nuevo', f, async (data) => copies.push(data)), {
    local: false,
    file: false,
  });
  assert.deepEqual(copies, ['nuevo']);
  assert.equal(f.data, 'anterior');
});
