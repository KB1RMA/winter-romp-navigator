/** Said while the map loads. Nothing here may sound like a fact about a trail. */
const LINES = ['No whining.', 'Airing down…', 'Checking the winch…'];

/** An original drawing of a boxy old off-roader, bouncing along. */
export const LoadingTruck = () => (
  <div className="loading">
    <svg className="truck" viewBox="0 0 160 90" aria-hidden="true">
      <g className="body">
        {/* Roof rack */}
        <path d="M34 12h62v4H34zm4 4h3v6h-3zm50 0h3v6h-3z" />
        {/* Cab, hood, bumpers and spare */}
        <path d="M24 22h72l12 20h32q6 0 6 6v18h-12a17 17 0 0 0-34 0H62a17 17 0 0 0-34 0H18V28q0-6 6-6z" />
        <rect x="8" y="30" width="10" height="28" rx="4" />
        <rect x="142" y="60" width="12" height="7" rx="2" />
        <path
          className="glass"
          d="M28 28h22v15H28zm27 0h19v15H55zm24 0h15l9 15H79z"
        />
      </g>
      {[45, 113].map((x) => (
        <g
          key={x}
          className="wheel"
          style={{ transformOrigin: `${String(x)}px 68px` }}
        >
          <circle cx={x} cy="68" r="14" />
          <path
            className="glass"
            d={`M${String(x - 2)} 58h4v20h-4z M${String(x - 10)} 66h20v4h-20z`}
          />
        </g>
      ))}
    </svg>
    <div className="lines" aria-hidden="true">
      {LINES.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  </div>
);
