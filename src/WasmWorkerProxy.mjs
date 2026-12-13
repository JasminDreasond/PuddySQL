export default class WasmWorkerProxy {
  #worker;
  #nextId = 0;
  #closed = false;
  /** @type {Map<number, {resolve: (value: any) => void, reject: (err: unknown) => void}>} */
  #pending = new Map();

  /** @param {import('./SqliteTypes.mjs').BrowserWorker} worker */
  constructor(worker) {
    if (!worker?.postMessage || !worker.terminate)
      throw new TypeError('Expected a dedicated Worker.');
    this.#worker = worker;
    worker.onmessage = ({ data: { id, result, error } }) => {
      const request = this.#pending.get(id);
      if (!request) return;
      this.#pending.delete(id);
      if (error) request.reject(Object.assign(new Error(error.message), error));
      else request.resolve(result);
    };
    worker.onerror = (event) => this.#stop(new Error(event.message || 'SQLite worker failed.'));
    worker.onmessageerror = () => this.#stop(new Error('Invalid SQLite worker response.'));
  }

  /**
   * @param {Error} error
   * @since — v1.0.0
   */
  #stop(error) {
    this.#closed = true;
    this.#worker.terminate();
    for (const request of this.#pending.values()) request.reject(error);
    this.#pending.clear();
  }

  /**
   * @param {string} method @param {unknown[]} args @returns {Promise<any>}
   * @since — v1.0.0
   */
  #request(method, ...args) {
    return new Promise((resolve, reject) => {
      if (this.#closed) return reject(new Error('SQLite worker is closed.'));
      const id = ++this.#nextId;
      this.#worker.postMessage({ id, method, args });
      this.#pending.set(id, { resolve, reject });
    });
  }

  /**
   * @param {import('./SqliteTypes.mjs').WasmOptions} options
   * @since — v1.0.0
   */
  async open(options) {
    try {
      await this.#request('open', options);
    } catch (error) {
      this.#stop(new Error('SQLite worker initialization failed.'));
      throw error;
    }
  }

  /**
   * @param {string} sql @param {any[]} params
   * @since — v1.0.0
   */
  all(sql, params) {
    return this.#request('all', sql, params);
  }
  /**
   * @param {string} sql @param {any[]} params
   * @since — v1.0.0
   */
  get(sql, params) {
    return this.#request('get', sql, params);
  }
  /**
   * @param {string} sql @param {any[]} params
   * @since — v1.0.0
   */
  run(sql, params) {
    return this.#request('run', sql, params);
  }

  /**
   * @since — v1.0.0
   */
  async close() {
    if (this.#closed) return;
    const done = this.#request('close');
    this.#closed = true;
    try {
      await done;
    } finally {
      this.#stop(new Error('SQLite worker is closed.'));
    }
  }
}
