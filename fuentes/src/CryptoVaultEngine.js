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

  // Genera exactamente el mismo JSON decimal, sin una cadena por cada byte.
  static envelope(prefix, bytes) {
    const block = new Uint8Array(262144),
      decoder = new TextDecoder(),
      parts = [prefix];
    let pos = 0;
    for (let i = 0; i < bytes.length; i++) {
      if (pos > block.length - 4) {
        parts.push(decoder.decode(block.subarray(0, pos)));
        pos = 0;
      }
      const v = bytes[i];
      if (i) block[pos++] = 44;
      if (v >= 100) block[pos++] = 48 + Math.floor(v / 100);
      if (v >= 10) block[pos++] = 48 + (Math.floor(v / 10) % 10);
      block[pos++] = 48 + (v % 10);
    }
    parts.push(decoder.decode(block.subarray(0, pos)), ']}');
    return parts.join('');
  }
  // Solo compactamos listas canónicas. El resto sigue la ruta JSON original.
  static compact(text) {
    const marker = ',"ciphertext":[';
    if (typeof text !== 'string' || !text.endsWith(']}')) return null;
    const start = text.indexOf(marker);
    if (start < 0 || start > 4096) return null;
    const first = start + marker.length,
      end = text.length - 2;
    const bytes = new Uint8Array(Math.ceil((end - first) / 2));
    let count = 0;
    for (let i = first; i < end;) {
      const offset = i;
      let value = text.charCodeAt(i++) - 48;
      if (value < 0 || value > 9) return null;
      while (i < end && text.charCodeAt(i) !== 44) {
        const digit = text.charCodeAt(i++) - 48;
        if (!value || digit < 0 || digit > 9 || i - offset > 3) return null;
        value = value * 10 + digit;
      }
      if (value > 255 || i === end - 1) return null;
      bytes[count++] = value;
      i++;
    }
    return { prefix: text.slice(0, first), bytes: bytes.slice(0, count) };
  }
  static async encrypt(dataObj, password, options = {}) {
    return this.encryptJSON(JSON.stringify(dataObj), password, options);
  }
  static async encryptJSON(json, password, options = {}) {
    const iterations = options.iterations || this.ITERATIONS;
    const salt = options.salt
      ? new Uint8Array(options.salt)
      : crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = options.key || (await this.deriveKey(password, salt, iterations));
    const plaintext = new TextEncoder().encode(json);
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
      return this.envelope(header.slice(0, -1) + ',"ciphertext":[', new Uint8Array(encryptedBuffer));
    } finally {
      plaintext.fill(0);
    }
  }

  static async decrypt(encryptedPayloadStr, password) {
    let decryptedBuffer = null;
    try {
      const packed = this.compact(encryptedPayloadStr);
      const payload = JSON.parse(packed ? packed.prefix + ']}' : encryptedPayloadStr);
      if (packed) payload.ciphertext = packed.bytes;
      const ciphertextSource = payload && (payload.ciphertext || payload.data);
      if (
        !payload ||
        typeof payload !== 'object' ||
        Array.isArray(payload) ||
        (payload.version != null && payload.version !== 2) ||
        (payload.kdf != null && payload.kdf !== 'PBKDF2-HMAC-SHA-256') ||
        !Array.isArray(payload.salt) ||
        !Array.isArray(payload.iv) ||
        (!packed && !Array.isArray(ciphertextSource))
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
        (!packed && !validBytes(ciphertextSource))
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
        packed ? ciphertextSource : new Uint8Array(ciphertextSource),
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
