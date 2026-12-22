/** Coordinates export triggering and temporary hiding of overlay UI chrome during capture. */
export class ExportController {
    constructor({
        isBusy,
        perfLog,
        monotonicTime,
        finishText,
        refresh,
        onExport,
        prepareExport,
        hiddenActors,
        getTooltip,
        log = (line) => console.debug(line),
    }) {
        this._isBusy = isBusy;
        this._perfLog = perfLog;
        this._monotonicTime = monotonicTime;
        this._finishText = finishText;
        this._refresh = refresh;
        this._onExport = onExport;
        this._prepareExport = prepareExport;
        this._hiddenActors = hiddenActors;
        this._getTooltip = getTooltip;
        this._log = log;
    }

    run(action, start) {
        if (this._isBusy()) return;
        let started = start;
        if (start === undefined) started = this._perfLog?.() ? this._monotonicTime() : null;
        this._finishText(true);
        this._refresh();
        this._onExport(
            action,
            started === null
                ? undefined
                : () => {
                      this._log(`mirx-perf export ms=${(this._monotonicTime() - started) / 1000}`);
                  },
        );
    }

    // Capture is synchronous: restore the exact UI state even when capture fails.
    withContent(callback) {
        // A newly shown or resized canvas may still need allocation. Asking for
        // its allocation forces pending stage layout and any allocation repaint.
        this._prepareExport();
        const actors = this._hiddenActors().filter(Boolean);
        const visibility = actors.map((actor) => actor.visible);
        const tooltip = this._getTooltip();
        const tooltipOpacity = tooltip.actor.opacity;
        tooltip.hideNow();
        try {
            actors.forEach((actor) => {
                actor.hide();
            });
            return callback();
        } finally {
            tooltip.actor.opacity = tooltipOpacity;
            actors.forEach((actor, i) => {
                if (visibility[i]) actor.show();
                else actor.hide();
            });
        }
    }
}
