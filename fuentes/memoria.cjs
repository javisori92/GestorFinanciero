// Adaptador volátil para pruebas del núcleo. No escribe en el disco.
module.exports = function memoryPlatform() {
  const items = new Map();
  let queue = Promise.resolve();
  return {
    get: (key) => items.get(key) ?? null,
    set(key, data) {
      items.set(key, data);
      return true;
    },
    read: async (key) => items.get(key),
    put: async (key, data) => {
      items.set(key, data);
    },
    remove: async (key) => {
      items.delete(key);
    },
    exclusive(task) {
      const next = queue.then(task, task);
      queue = next;
      return next;
    },
    file: async (handle) => ({ text: async () => handle.data }),
    async begin(handle) {
      let pending;
      return {
        async write(data) {
          pending = data;
        },
        async close() {
          handle.data = pending;
        },
        async abort() {
          pending = undefined;
        },
      };
    },
  };
};
