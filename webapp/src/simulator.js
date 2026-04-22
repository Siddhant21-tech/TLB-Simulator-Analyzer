// simulator.js
// A full translation of the TLB Simulation engine into JavaScript

export class PageTable {
  constructor(num_pages, num_frames, seed = 42) {
    if (num_pages <= 0 || num_frames <= 0) {
      throw new Error("num_pages and num_frames must be positive integers.");
    }
    this.num_pages = num_pages;
    this.num_frames = num_frames;
    this.table = new Map();
    this._build(seed);
  }

  // Simple pseudo-random number generator (LCG)
  _pseudoRandom(seed) {
    let value = seed;
    return function() {
      value = (value * 9301 + 49297) % 233280;
      return value / 233280;
    };
  }

  _build(seed) {
    const rng = this._pseudoRandom(seed);
    for (let page = 0; page < this.num_pages; page++) {
      const frame = Math.floor(rng() * this.num_frames);
      this.table.set(page, frame);
    }
  }

  lookup(page_number) {
    if (!this.table.has(page_number)) {
      throw new Error(`Page ${page_number} is not in the page table`);
    }
    return this.table.get(page_number);
  }
}

export class TLBBase {
  constructor(size) {
    if (size <= 0) throw new Error("TLB size must be a positive integer.");
    this.size = size;
    this.hits = 0;
    this.misses = 0;
  }

  getHitRatio() {
    const total = this.hits + self.misses || (this.hits + this.misses);
    return total > 0 ? this.hits / total : 0;
  }
  
  getMissRatio() {
    const total = this.hits + this.misses;
    return total > 0 ? this.misses / total : 0;
  }

  reset() {
    this.hits = 0;
    this.misses = 0;
  }
}

export class LRUTLB extends TLBBase {
  constructor(size) {
    super(size);
    // Maps preserve insertion order. We use this to simulate an LRU Cache.
    // The most recently used items are re-inserted (moved to the end of the map).
    // The least recently used items will naturally sit at the start of the map (first key).
    this.cache = new Map();
  }

  lookup(page_number) {
    if (this.cache.has(page_number)) {
      const frame = this.cache.get(page_number);
      // Move to end (most recently used)
      this.cache.delete(page_number);
      this.cache.set(page_number, frame);
      this.hits++;
      return frame;
    } else {
      this.misses++;
      return null;
    }
  }

  update(page_number, frame_number) {
    if (this.cache.has(page_number)) {
      this.cache.delete(page_number);
      this.cache.set(page_number, frame_number);
    } else {
      if (this.cache.size >= this.size) {
        // Evict LRU (first item in the Map)
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }
      this.cache.set(page_number, frame_number);
    }
  }

  reset() {
    super.reset();
    this.cache.clear();
  }
}

export class FIFOTLB extends TLBBase {
  constructor(size) {
    super(size);
    this.cache = new Map();
    this.queue = [];
  }

  lookup(page_number) {
    if (this.cache.has(page_number)) {
      this.hits++;
      return this.cache.get(page_number);
    } else {
      this.misses++;
      return null;
    }
  }

  update(page_number, frame_number) {
    if (this.cache.has(page_number)) {
      this.cache.set(page_number, frame_number);
    } else {
      if (this.cache.size >= this.size) {
        const oldest = this.queue.shift();
        this.cache.delete(oldest);
      }
      this.cache.set(page_number, frame_number);
      this.queue.push(page_number);
    }
  }

  reset() {
    super.reset();
    this.cache.clear();
    this.queue = [];
  }
}

export function createTLB(policy, size) {
  policy = policy.toUpperCase().trim();
  if (policy === "LRU") return new LRUTLB(size);
  if (policy === "FIFO") return new FIFOTLB(size);
  throw new Error("Unknown Policy");
}

export function generateRandomReferences(num_references, num_pages, page_size = 256, locality = 0.7, seed = 0) {
  let rngValue = seed;
  const pseudoRandom = () => {
    rngValue = (rngValue * 9301 + 49297) % 233280;
    return rngValue / 233280;
  };

  const hot_set_size = Math.max(1, Math.floor(num_pages / 5));
  const hot_pages = [];
  for(let i=0; i<hot_set_size; i++) {
     hot_pages.push(Math.floor(pseudoRandom() * num_pages));
  }

  const references = [];
  for (let i = 0; i < num_references; i++) {
    let page;
    if (pseudoRandom() < locality) {
      page = hot_pages[Math.floor(pseudoRandom() * hot_pages.length)];
    } else {
      page = Math.floor(pseudoRandom() * num_pages);
    }
    const offset = Math.floor(pseudoRandom() * page_size);
    references.push((page * page_size) + offset);
  }
  return references;
}

export class TLBSimulator {
  constructor(tlb, pageTable, pageSize = 256) {
    this.tlb = tlb;
    this.pageTable = pageTable;
    this.pageSize = pageSize;
  }

  run(references) {
    this.tlb.reset();
    
    // Process references but don't save per-access log to keep it fast
    // and avoid giant memory allocations on large reference sets out of the box
    for (let i = 0; i < references.length; i++) {
        const vaddr = references[i];
        const page_number = Math.floor(vaddr / this.pageSize);
        const offset = vaddr % this.pageSize;

        let frame = this.tlb.lookup(page_number);
        if (frame === null) {
            frame = this.pageTable.lookup(page_number);
            this.tlb.update(page_number, frame);
        }
    }

    return {
        total: this.tlb.hits + this.tlb.misses,
        hits: this.tlb.hits,
        misses: this.tlb.misses,
        hitRatio: this.tlb.getHitRatio(),
        missRatio: this.tlb.getMissRatio()
    };
  }
}

export function computeEmat(hitRatio, tlbTime, memTime) {
  const h = Math.max(0.0, Math.min(1.0, hitRatio));
  const emat = h * (tlbTime + memTime) + (1 - h) * (tlbTime + 2 * memTime);
  return Number(emat.toFixed(4));
}
