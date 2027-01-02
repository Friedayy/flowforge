import { Zap, Braces, Database, Send } from 'lucide-react';
import { Mark } from './brand';

const nodes = [
  {
    Icon: Zap,
    x: 100,
    y: 120,
    color: '#ffd397',
    line: 'M100 135 L190 187 Q202 194 217 186 L232 177 Q247 169 260 177 L318 211',
  },
  {
    Icon: Braces,
    x: 535,
    y: 120,
    color: '#97caff',
    line: 'M320 211 L375 180 Q390 171 406 180 L422 189 Q437 198 452 189 L535 140',
  },
  {
    Icon: Database,
    x: 118,
    y: 322,
    color: '#83efcc',
    line: 'M118 338 L187 298 Q197 292 197 282 V271 Q197 259 211 251 L320 193',
  },
  {
    Icon: Send,
    x: 524,
    y: 322,
    color: '#c2a6ff',
    line: 'M320 194 L424 252 Q441 260 441 272 V281 Q441 292 454 299 L524 339',
  },
];

export function Illustration() {
  return (
    <div
      className="scene"
      aria-hidden="true"
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          '--dx',
          ((e.clientX - box.left) / box.width - 0.5) * 14 + 'px',
        );
        e.currentTarget.style.setProperty(
          '--dy',
          ((e.clientY - box.top) / box.height - 0.5) * 12 + 'px',
        );
      }}
    >
      <svg viewBox="0 0 640 432" fill="none">
        <defs>
          <linearGradient id="slate" x2=".3" y2="1">
            <stop stopColor="#38364f" />
            <stop offset="1" stopColor="#191827" />
          </linearGradient>
          <linearGradient id="violet" x2=".6" y2="1">
            <stop stopColor="#bea3ff" />
            <stop offset=".55" stopColor="#8752ff" />
            <stop offset="1" stopColor="#5832ed" />
          </linearGradient>
          <linearGradient id="edge">
            <stop stopColor="#352594" />
            <stop offset=".5" stopColor="#986aff" />
            <stop offset="1" stopColor="#4724b0" />
          </linearGradient>
          <filter id="glow" x="-50%" width="200%" y="-50%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        {nodes.map(({ line }, i) => (
          <g key={line}>
            <path
              d={line}
              stroke="#8353ff"
              strokeWidth="9"
              opacity=".55"
              filter="url(#glow)"
            />
            <path d={line} stroke="#a58aff" strokeWidth="2.5" />
            <path
              d={line}
              className="pulse"
              pathLength={100}
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              style={{ animationDelay: -i * 0.64 + 's' }}
            />
          </g>
        ))}
        {nodes.map(({ Icon, x, y, color }, i) => (
          <g key={x} transform={`translate(${x},${y})`}>
            <ellipse
              cy="36"
              rx="59"
              ry="28"
              fill="#020211"
              opacity=".85"
              filter="url(#glow)"
            />
            <g className="bob" style={{ animationDelay: -i * 1.25 + 's' }}>
              {[14, 9, 0].map((h) => (
                <rect
                  key={h}
                  transform={`translate(0 ${h}) scale(1 .63) rotate(45)`}
                  x="-54"
                  y="-54"
                  width="108"
                  height="108"
                  rx="24"
                  stroke={
                    h === 0 ? '#74708f' : h === 14 ? '#49425e' : '#282637'
                  }
                  strokeWidth="2"
                  fill={h === 0 ? 'url(#slate)' : '#161423'}
                />
              ))}
              <Icon
                x="-25"
                y="-27"
                width="50"
                height="50"
                stroke={color}
                strokeWidth={1.7}
                transform="scale(1 .82)"
              />
              <circle cx="29" cy="29" r="3" fill={color} />
            </g>
          </g>
        ))}
        <g transform="translate(320 207)">
          {[49, 32, 25, 9].map((h) => (
            <rect
              key={h}
              transform={`translate(0 ${h}) scale(1 .59) rotate(45)`}
              x="-85"
              y="-85"
              width="170"
              height="170"
              rx="28"
              stroke={h === 32 ? '#dfd4ff' : '#a989ff'}
              strokeWidth="2.5"
              fill={h === 32 ? '#bb9dff' : 'url(#edge)'}
            />
          ))}
          <g className="heart">
            {[14, 0].map((h) => (
              <rect
                key={h}
                transform={`translate(0 ${h - 14}) scale(1 .59) rotate(45)`}
                x="-85"
                y="-85"
                width="170"
                height="170"
                rx="28"
                stroke={h ? '#d1beff' : '#eadfff'}
                strokeWidth="2.5"
                fill={h ? 'url(#edge)' : 'url(#violet)'}
              />
            ))}
            <g transform="translate(-45 -55) scale(1 .8)" color="white">
              <svg width="90" height="90">
                <Mark />
              </svg>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
