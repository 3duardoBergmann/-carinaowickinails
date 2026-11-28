import {
  BUTTERFLY_ANTENNAE, BUTTERFLY_PATH, BUTTERFLY_VIEWBOX, FLOURISH_GUIDE, FLOURISH_PATH,
} from './paths';
import styles from './Logo.module.css';

/** Borboleta da marca (vetorizada a partir do arquivo oficial). */
export function Butterfly({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      className={className}
      viewBox="-40 60 1496 1040"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      data-viewbox={BUTTERFLY_VIEWBOX}
    >
      <path d={BUTTERFLY_PATH} fill="currentColor" />
      <path d={BUTTERFLY_ANTENNAE} fill="none" stroke="currentColor" strokeWidth={16} strokeLinecap="round" />
    </svg>
  );
}

const split = (s: string) =>
  Array.from(s).map((ch, i) =>
    ch === ' ' ? (
      <span key={i} className={styles.space} aria-hidden />
    ) : (
      <span key={i} className={styles.charMask} aria-hidden>
        <span className={styles.char} data-char>
          {ch}
        </span>
      </span>
    ),
  );

/**
 * Assinatura completa: floreio "C" + borboleta + CARINA OWICKI / NAIL DESIGNER.
 * Proporções copiadas da logomarca oficial (Montserrat com tracking amplo).
 * `animated` prepara a estrutura usada pela abertura (máscara de escrita e letras).
 */
export function LogoLockup({ className, animated = false, idPrefix = 'logo' }: { className?: string; animated?: boolean; idPrefix?: string }) {
  const maskId = `${idPrefix}-flourish-mask`;
  return (
    <div className={`${styles.lockup} ${className ?? ''}`} role="img" aria-label="Carina Owicki Nail Designer" data-lockup>
      <svg className={styles.art} viewBox="64 146 286 132" aria-hidden>
        {animated && (
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="664" height="880">
              {FLOURISH_GUIDE.map((d, i) => (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={78}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  strokeDasharray="1 1"
                  data-guide
                />
              ))}
            </mask>
          </defs>
        )}
        <g transform="translate(68 164) scale(.125)" data-flourish>
          <path d={FLOURISH_PATH} fill="currentColor" mask={animated ? `url(#${maskId})` : undefined} />
        </g>
        <g transform="translate(286 150) scale(.04096)">
          <g className={styles.butterfly} data-butterfly>
            <path d={BUTTERFLY_PATH} fill="var(--rose)" />
            <path d={BUTTERFLY_ANTENNAE} fill="none" stroke="var(--rose)" strokeWidth={14} strokeLinecap="round" />
          </g>
        </g>
      </svg>
      <span className={styles.name} data-name>
        {split('CARINA OWICKI')}
      </span>
      <span className={styles.role} data-role>
        {split('NAIL DESIGNER')}
      </span>
    </div>
  );
}
