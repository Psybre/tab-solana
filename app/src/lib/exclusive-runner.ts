/** Tasks handle their own errors: the runner only decides when they run. */
type Task = () => Promise<void>;

/** Runs one task at a time. A task asked for meanwhile can wait its turn. */
export function createExclusiveRunner() {
  let busy = false;
  let queued: Task | null = null;

  async function run(
    task: Task,
    { whenBusy = "skip" }: { whenBusy?: "skip" | "queue" } = {},
  ): Promise<void> {
    if (busy) {
      if (whenBusy === "queue") {
        queued = task;
      }
      return;
    }
    busy = true;
    try {
      await task();
    } finally {
      busy = false;
      const next = queued;
      queued = null;
      if (next) {
        await run(next);
      }
    }
  }

  return {
    run,
    cancelQueued: () => {
      queued = null;
    },
  };
}
