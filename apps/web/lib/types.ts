export interface LateRecord { late: number; n: number }

export type RowState = "open" | "closed" | "late" | "on_time";

export interface BoardRow {
  market: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  /** Scheduled departure, UK local "HH:MM". */
  std: string;
  /** Running date "YYYY-MM-DD". */
  date: string;
  rid: string;
  thresholdMin: number;
  /** Trading closes at this unix time (scheduled departure). */
  closesAt: number;
  state: RowState;
  /** YES price, 0..1, while trading. */
  price: number | null;
  /** The price the market opened at, 0..1. */
  openPrice?: number;
  /** Collateral in the pool, USDC. */
  pool: number;
  /** Live running status from Darwin, for trains not yet settled. */
  live?: {
    status: string;
    delayMin?: number;
    cancelled?: boolean;
    eta?: string;
    ata?: string;
    sta?: string;
  };
  /** Settlement, once written on-chain. */
  settlement?: { signature: string; memo: string; at: number | null };
  /**
   * Whether anyone held cover when it settled, from the pool's own result memo:
   * a pool that got back exactly what it put in sold no cover. Unset until the pool is swept.
   */
  cover?: "held" | "none";
  /** Sales stopped before departure because live data already forecasts a delay or cancellation. */
  suspended?: boolean;
}

export interface Board {
  generatedAt: number;
  authority: string;
  rows: BoardRow[];
  /** The most recent train that ran late while someone held cover, from any day. */
  lastPayout?: { from: string; to: string; fromName: string; toName: string; std: string; date: string; memo?: string; signature?: string };
  stats: {
    markets: number;
    settled: number;
    late: number;
    paid: number;
    openPool: number;
    /** Whitstable directions, plus every route that has settled, keyed "FROM>TO". */
    record: { up: LateRecord; down: LateRecord; routes?: Record<string, LateRecord> };
  };
  /** Cover on any train, opened on request: present when switched on. */
  anyTrain?: { dailyCap: number; openedToday: number };
}

/** A direct train between two stations, as offered for cover on request. */
export interface OfferedTrain {
  rid: string;
  /** "HH:MM", UK local. */
  std: string;
  date: string;
  closesAt: number;
  platform?: string | null;
  /** Forecast minutes late at departure, when Darwin has one. */
  forecastLate: number;
  /** Its market, when one is already open. */
  market?: string;
  state?: RowState;
  /** Price of $1 of cover now, or the price it would open at. */
  price: number | null;
  /** Why it cannot be opened, when it cannot. */
  reason?: string;
}

export interface TrainsReply {
  from: string;
  to: string;
  fromName: string;
  toName: string;
  /** This route's own record, when it has one. */
  record?: LateRecord;
  /** The opening price for a train on this route, 0..1. */
  opensAt: number;
  trains: OfferedTrain[];
}

export interface Position {
  market: string;
  yes: number;
  no: number;
  claimable: boolean;
}

export interface Me {
  wallet: string;
  usdc: number;
  positions: Position[];
}

export const STATIONS: Record<string, string> = {
  WHI: "Whitstable",
  VIC: "London Victoria",
  STP: "London St Pancras",
};

export interface PoolLedger {
  operator: string;
  pools: number;
  deposited: number;
  net: number;
  returnPct: number;
  results: { rid: string; from: string; to: string; std: string; deposited: number; returned: number; net: number; signature: string; at: number | null }[];
}
