import { useId } from "react";

const ink = "#22131b";
const paper = "#fff3cc";
const fire = "#ff4727";

type Expression = { playful: boolean };

function Jack({ playful }: Expression) {
  return (
    <>
      <path
        fill={ink}
        d="M92 154Q47 200 86 244L57 283 143 277 198 180 309 285 386 254 352 217Q389 146 322 116Z"
      />
      <path d="M104 167Q90 267 190 325L248 338Q345 289 339 161Z" />
      <path
        fill={fire}
        d="M85 171Q12 126 86 83L266 55Q362 44 357 149L280 175Z"
      />
      <path d="M279 141Q293 39 414 32L373 82 344 85 358 98Z" />
      <path
        fill={ink}
        d="M74 155Q189 103 357 134L366 170Q257 137 140 199L98 235Z"
      />
      <path fill={fire} d="M287 121 314 147 289 176 264 149Z" />
      {playful ? (
        <>
          <path
            fill="none"
            d="M151 209Q170 187 193 201M248 219Q269 193 291 215"
          />
          <ellipse cx="180" cy="229" rx="10" ry="16" fill={ink} />
          <circle cx="224" cy="243" r="11" fill={fire} />
          <path
            fill="none"
            strokeWidth="10"
            d="M174 264Q237 317 293 244M281 241L298 248"
          />
          <path stroke={fire} d="M145 249l8-6M157 253l8-6" />
        </>
      ) : (
        <>
          <path
            fill={ink}
            d="M157 202 211 221 162 226ZM243 212 310 182 295 208Z"
          />
          <path
            fill={ink}
            d="M182 212 195 232 182 246 169 228ZM269 203 282 220 269 235 256 216Z"
          />
          <path fill={fire} d="M221 224 238 249 211 251Z" />
          <path d="M155 256Q239 292 310 234 258 348 155 256Z" />
          <path
            strokeWidth="5"
            d="M203 270 213 291M231 269 236 300M260 262 255 295M283 252 274 283"
          />
        </>
      )}
    </>
  );
}

function Queen({ playful }: Expression) {
  return (
    <>
      <path
        fill={ink}
        d="M224 124C109 29 32 162 95 221Q23 247 83 318L175 311 225 262 297 327Q435 298 357 204C406 105 283 61 224 124Z"
      />
      <path d="M115 168Q122 313 224 341 323 314 335 168L278 125 223 178 172 122Z" />
      <path
        fill={fire}
        d="M135 139 87 46 175 90 223 15 271 90 360 46 313 139 267 125 223 164 178 125Z"
      />
      <path d="M223 58 245 96 223 127 201 96Z" />
      {playful ? (
        <>
          <path
            fill="none"
            d="M149 188Q171 164 198 187M249 191Q275 178 297 196"
          />
          {[178, 270].map((x) => (
            <g key={x} transform={`translate(${x} 219)`}>
              <ellipse rx="23" ry="21" fill="white" strokeWidth="6" />
              <ellipse cx="-10" rx="10" ry="15" fill={ink} />
            </g>
          ))}
          <path d="M224 227 215 246 230 246" fill="none" />
          <path
            fill={fire}
            d="M173 250Q206 272 220 263L230 269 262 265Q207 318 173 250Z"
          />
          <circle cx="276" cy="252" r="5" fill={ink} stroke="none" />
        </>
      ) : (
        <>
          <path
            fill={ink}
            d="M128 187 207 213Q151 229 128 187ZM319 187 241 213Q298 229 319 187Z"
          />
          <path
            fill={ink}
            d="M178 208 191 227 178 246 165 227ZM270 208 283 227 270 246 257 227Z"
          />
          <path d="M224 216 210 246 228 246" fill="none" />
          <path
            fill={fire}
            d="M165 253 213 266 224 259 235 266 284 253Q223 349 165 253Z"
          />
          <path d="M195 274Q224 283 254 274" fill="none" />
        </>
      )}
      {[105, 343].map((x) => (
        <path
          key={x}
          transform={`translate(${x} 264)`}
          fill={fire}
          d="M0-29 17 0 0 29-17 0Z"
        />
      ))}
    </>
  );
}

function King({ playful }: Expression) {
  return (
    <>
      <path
        fill={ink}
        d="M90 140 58 212 90 201 63 283 125 261 117 333 167 319 224 402 281 319 331 333 323 261 385 283 358 201 390 212 358 140Z"
      />
      <path d="M101 132 127 246 224 305 321 246 347 132Z" />
      <path
        fill={fire}
        d="M98 154 66 40 153 99 161 33 224 92 287 33 295 99 382 40 350 154Z"
      />
      <path d="M92 122H356L347 162H101Z" />
      <path fill={ink} d="M224 99 251 139 224 177 197 139Z" />
      {playful ? (
        <>
          <path
            fill="none"
            strokeWidth="12"
            d="M138 197Q161 181 190 194M250 192Q277 165 306 189"
          />
          <path fill="none" strokeWidth="10" d="M150 225Q169 197 191 222" />
          <ellipse cx="279" cy="216" rx="11" ry="17" fill={ink} />
          <path d="M161 275Q224 307 287 275Q239 359 161 275Z" />
          <path
            fill={fire}
            d="M224 247C163 219 148 303 103 236Q108 326 224 270 343 312 345 223C300 292 280 218 224 247Z"
          />
          <ellipse cx="224" cy="241" rx="24" ry="19" />
        </>
      ) : (
        <>
          <path
            fill={ink}
            d="M114 177 202 202 202 215 137 204ZM334 177 246 202 246 215 311 204Z"
          />
          <path
            fill={ink}
            d="M172 203 185 220 172 239 159 220ZM276 203 289 220 276 239 263 220Z"
          />
          <path
            d="M224 244Q170 221 135 264L100 249Q141 322 224 276 307 322 348 249L313 264Q278 221 224 244Z"
            fill={fire}
          />
          <path d="M224 209 248 251 224 264 200 251Z" />
          <path d="M172 301Q224 318 276 301L252 330H196Z" />
          <path strokeWidth="5" d="M208 310V330M240 310V330" />
        </>
      )}
    </>
  );
}

export function WildCourt({ rank, playful }: { rank: string } & Expression) {
  const screen = useId();
  if (rank === "joker") {
    return <image href="/joker.svg" x="7" y="40" width="126" height="120" />;
  }
  return (
    <svg
      x="7"
      y="40"
      width="126"
      height="120"
      viewBox="0 0 450 430"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={screen}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <circle cx="3" cy="3" r="1.7" fill={ink} />
        </pattern>
      </defs>
      <path
        fill={`url(#${screen})`}
        d="M12 167 130 147 115 38 205 114 282 4 291 136 448 92 370 207 448 282 347 290 401 412 260 366 188 429 155 350 13 401 70 282 0 252 88 226Z"
      />
      <g
        transform={`rotate(${rank === "Q" ? 9 : -9} 224 220)`}
        fill={paper}
        stroke={ink}
        strokeWidth="8"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {rank === "J" ? (
          <>
            <path fill={ink} d="M126 296Q224 266 322 296L356 365H92Z" />
            <path fill={fire} d="M133 277Q210 327 312 294L296 347 157 374Z" />
            <path
              fill={fire}
              d="M309 280Q237 333 144 325L161 361Q248 361 322 316Z"
            />
            <Jack playful={playful} />
          </>
        ) : rank === "Q" ? (
          <>
            <path
              fill={fire}
              d="M71 363Q99 277 224 296 349 277 377 363Q224 406 71 363Z"
            />
            <path d="M133 302Q143 349 224 365 305 349 315 302Z" />
            <Queen playful={playful} />
            <path d="M224 344 241 364 224 385 207 364Z" />
          </>
        ) : (
          <>
            <path
              fill={fire}
              d="M57 351Q72 286 224 284 376 286 391 351L365 374H83Z"
            />
            <path d="M94 286Q224 350 354 286C399 275 399 326 371 332Q224 395 77 332C49 326 49 275 94 286Z" />
            <path
              fill={ink}
              d="M95 305 104 322 86 322ZM139 321 148 338 130 338ZM309 321 318 338 300 338ZM353 305 362 322 344 322Z"
            />
            <g transform="translate(22 22) scale(.9)">
              <King playful={playful} />
            </g>
          </>
        )}
      </g>
    </svg>
  );
}
