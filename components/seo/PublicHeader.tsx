import React from 'react';
import Link from 'next/link';
import styles from './publicPages.module.css';

interface PublicHeaderProps {
  currentPath?: string;
}

export default function PublicHeader({ currentPath }: PublicHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={`${styles.shell} ${styles.headerInner}`}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandDot} aria-hidden="true">D</span>
          DukaaOn
          <span className={styles.brandTag}>For Sellers</span>
        </Link>

        <nav aria-label="Main Navigation">
          <ul className={styles.navLinks}>
            <li>
              <Link
                href="/"
                className={styles.navLink}
                style={{ color: (currentPath === '/' || currentPath === '/sellers') ? 'var(--primary)' : undefined }}
              >
                Overview
              </Link>
            </li>
            <li>
              <Link
                href="/compare"
                className={styles.navLink}
                style={{ color: currentPath === '/compare' ? 'var(--primary)' : undefined }}
              >
                Why We’re Unique
              </Link>
            </li>
            <li>
              <Link
                href="/kerala"
                className={styles.navLink}
                style={{ color: currentPath === '/kerala' ? 'var(--primary)' : undefined }}
              >
                Kerala Hub (14 Districts)
              </Link>
            </li>
            <li>
              <Link
                href="/articles"
                className={styles.navLink}
                style={{ color: currentPath === '/articles' ? 'var(--primary)' : undefined }}
              >
                Articles & Guides
              </Link>
            </li>
            <li>
              <Link
                href="/sellers/languages"
                className={styles.navLink}
                style={{ color: currentPath === '/sellers/languages' ? 'var(--primary)' : undefined }}
              >
                Languages
              </Link>
            </li>
          </ul>
        </nav>

        <div className={styles.navActions}>
          <Link href="/login" className={`${styles.btnOutline} ${styles.btnSmall}`}>
            Sign In
          </Link>
          <Link href="/signup" className={`${styles.btnPrimary} ${styles.btnSmall}`}>
            Register Free →
          </Link>
        </div>
      </div>
    </header>
  );
}
