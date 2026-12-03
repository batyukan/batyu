// A row of filter chips that link to the same page with one search parameter changed.

import Link from "next/link";
import styles from "./site.module.css";

export type Params = Record<string, string | undefined>;

export function pageHref(path: string, params: Params, change: Params) {
  const merged = { ...params, ...change };
  const q = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => !!e[1]));
  return `${path}${q.size ? `?${q}` : ""}`;
}

export function Chips({
  path,
  params,
  name,
  options,
  value,
}: {
  path: string;
  params: Params;
  name: string;
  options: readonly (readonly [string, string])[];
  value: string;
}) {
  return (
    <nav className={styles.toolbar} style={{ marginBottom: 12 }}>
      {options.map(([key, label]) => (
        <Link
          key={key}
          href={pageHref(path, params, { [name]: key || undefined, page: undefined })}
          className={`${styles.chip} ${key === value ? styles.chipActive : ""}`}
          aria-current={key === value ? "true" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
