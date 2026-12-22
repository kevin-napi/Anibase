/** Paper cut-outs of an anime summer: clouds up top, a quiet town below. */

function Cloud({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 220 90" className={`absolute ${className}`}>
      <path
        fill="currentColor"
        d="M14 86a20 20 0 0 1 4-39 26 26 0 0 1 34-20 36 36 0 0 1 66-9 28 28 0 0 1 42 18 24 24 0 0 1 34 18 17 17 0 0 1 10 32z"
      />
    </svg>
  );
}

/** Fills the sky behind its parent, ending in a bank of clouds. */
export function Clouds() {
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <Cloud className="drift top-6 left-[4%] w-40 text-white/60 sm:w-64" />
      <Cloud className="drift top-24 right-[6%] w-48 text-white/70 [animation-direction:alternate-reverse] sm:w-80" />
      <Cloud className="drift top-2 right-[34%] w-24 text-white/50 sm:w-36" />
      <svg
        viewBox="0 0 1440 170"
        className="absolute bottom-0 left-1/2 w-full min-w-[900px] -translate-x-1/2"
      >
        <path
          fill="white"
          fillOpacity="0.65"
          d="M0 170V92a70 70 0 0 1 104-30 84 84 0 0 1 150-14 66 66 0 0 1 98 36 90 90 0 0 1 158 8 60 60 0 0 1 96-6 96 96 0 0 1 172-28 72 72 0 0 1 112 30 88 88 0 0 1 154-22 64 64 0 0 1 104 26 92 92 0 0 1 162-30 74 74 0 0 1 130 32v76z"
        />
        <path
          className="fill-page"
          d="M0 170v-34a58 58 0 0 1 92-14 76 76 0 0 1 136-4 54 54 0 0 1 90 14 82 82 0 0 1 146-10 60 60 0 0 1 100 10 74 74 0 0 1 132-6 56 56 0 0 1 94 12 86 86 0 0 1 152-14 62 62 0 0 1 102 16 78 78 0 0 1 138-8 58 58 0 0 1 98 10 80 80 0 0 1 160 2v46z"
        />
      </svg>
    </div>
  );
}

const POLES = [130, 520, 905, 1290];

/** Rooftops and power lines along the top of the footer. */
export function Town() {
  return (
    <div aria-hidden className="flex justify-center overflow-hidden">
      <svg
        viewBox="0 0 1440 210"
        className="-mb-px w-full min-w-[900px] shrink-0"
      >
        {/* Houses further away. */}
        <path
          className="fill-sky"
          d="M0 210v-62h40l46-30 46 30h38v-34h74v34h56l52-34 52 34h42v-52h58v52h60l44-28 44 28h70v-24h92v24h38l50-34 50 34h44v-46h66v46h52l48-30 48 30h64v-30h80v30h46v-16h60v78z"
        />
        <g className="stroke-town" fill="none" strokeWidth="2">
          {[34, 46].map((y) =>
            [-255, ...POLES].map((x) => (
              <path key={`${x} ${y}`} d={`M${x} ${y}q192 34 388 0`} />
            )),
          )}
        </g>
        <g className="fill-town">
          {POLES.map((x) => (
            <path
              key={x}
              d={`M${x - 3} 210V22h6v188zM${x - 24} 32h48v4h-48zM${x - 18} 44h36v4h-36zM${x + 5} 56h10v18h-10z`}
            />
          ))}
          <path d="M0 210v-34l58-34 58 34h50v-22h20v22h30l62-38 62 38h26v-46h70v46h74l54-32 54 32h16v-26h16v26h44l66-40 66 40h40v-34h84v34h40l56-34 56 34h24v-22h18v22h36l60-36 60 36h30v-44h62v44h48l0 34z" />
        </g>
        {/* Someone's still up. */}
        <g className="fill-sun">
          <path d="M382 156h12v14h-12zM408 156h12v14h-12zM884 160h13v14h-13zM1352 158h13v14h-13z" />
        </g>
      </svg>
    </div>
  );
}
