class CryptoVaultEngine {
  static ITERATIONS = 600000;

  static async deriveKey(password, salt, iterations = CryptoVaultEngine.ITERATIONS) {
    if (typeof password !== 'string' || password.length === 0) {
      throw new Error('La contraseña no es válida.');
    }
    const passwordBytes = new TextEncoder().encode(password);
    try {
      const passwordKey = await crypto.subtle.importKey(
        'raw',
        passwordBytes,
        { name: 'PBKDF2' },
        false,
        ['deriveKey'],
      );
      return await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        passwordKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
      );
    } finally {
      passwordBytes.fill(0);
    }
  }

  static async encrypt(dataObj, password, options = {}) {
    const iterations = options.iterations || this.ITERATIONS;
    const salt = options.salt
      ? new Uint8Array(options.salt)
      : crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = options.key || (await this.deriveKey(password, salt, iterations));
    const plaintext = new TextEncoder().encode(JSON.stringify(dataObj));
    try {
      const encryptedBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
      // Evita una matriz JS de millones de números al exportar una bóveda grande.
      const header = JSON.stringify({
        version: 2,
        kdf: 'PBKDF2-HMAC-SHA-256',
        iterations,
        salt: Array.from(salt),
        iv: Array.from(iv),
      });
      const bytes = new Uint8Array(encryptedBuffer),
        chunks = [];
      for (let i = 0; i < bytes.length; i += 65536) chunks.push(bytes.subarray(i, i + 65536).join(','));
      return header.slice(0, -1) + ',"ciphertext":[' + chunks.join(',') + ']}';
    } finally {
      plaintext.fill(0);
    }
  }

  static async decrypt(encryptedPayloadStr, password) {
    let decryptedBuffer = null;
    try {
      const payload = JSON.parse(encryptedPayloadStr);
      const ciphertextSource = payload && (payload.ciphertext || payload.data);
      if (
        !payload ||
        typeof payload !== 'object' ||
        Array.isArray(payload) ||
        (payload.version != null && payload.version !== 2) ||
        (payload.kdf != null && payload.kdf !== 'PBKDF2-HMAC-SHA-256') ||
        !Array.isArray(payload.salt) ||
        !Array.isArray(payload.iv) ||
        !Array.isArray(ciphertextSource)
      ) {
        throw new Error('Formato de archivo cifrado inválido');
      }
      const validBytes = (values) =>
        values.every((value) => Number.isInteger(value) && value >= 0 && value <= 255);
      if (
        payload.salt.length !== 16 ||
        payload.iv.length !== 12 ||
        ciphertextSource.length < 16 ||
        !validBytes(payload.salt) ||
        !validBytes(payload.iv) ||
        !validBytes(ciphertextSource)
      ) {
        throw new Error('El archivo cifrado está incompleto o tiene un formato inválido');
      }
      // Las exportaciones antiguas sin `iterations` usaban 100.000 iteraciones.
      const iterations = payload.iterations == null ? 100000 : Number(payload.iterations);
      if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 2000000) {
        throw new Error('Parámetros de derivación no válidos');
      }
      const salt = new Uint8Array(payload.salt);
      const iv = new Uint8Array(payload.iv);
      const key = await this.deriveKey(password, salt, iterations);
      decryptedBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        new Uint8Array(ciphertextSource),
      );
      const plaintext = new TextDecoder().decode(decryptedBuffer);
      return JSON.parse(plaintext);
    } catch (e) {
      console.error('Error al abrir la bóveda:', e);
      throw new Error('Contraseña incorrecta o archivo dañado.');
    } finally {
      if (decryptedBuffer) new Uint8Array(decryptedBuffer).fill(0);
    }
  }
}
