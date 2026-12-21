import React from 'react';
import Link from 'next/link';
import styles from './publicPages.module.css';

export default function PublicFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.shell}>
        <div className={styles.footerGrid}>
          {/* Brand & Mission */}
          <div className={styles.footerCol}>
            <div className={styles.brand} style={{ color: '#fff', marginBottom: '16px' }}>
              <span className={styles.brandDot} aria-hidden="true">D</span>
              DukaaOn
              <span className={styles.brandTag} style={{ background: '#1e293b', color: '#ff8c61' }}>
                For Sellers
              </span>
            </div>
            <p style={{ color: '#9ca3af', fontSize: '14px', lineHeight: '1.6', maxWidth: '340px' }}>
              The connected wholesale platform & Cloud ERP for distributors, stockists, and manufacturers.
              Directly connected with verified retailers on{' '}
              <a
                href="https://www.dukaaon.in"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#ff8c61', fontWeight: 600, textDecoration: 'underline' }}
              >
                www.dukaaon.in
              </a>
              , with integrated doorstep delivery fulfillment at 0% commission.
            </p>
            <p style={{ color: '#6b7280', fontSize: '12px', marginTop: '16px' }}>
              Operated by Sixn8 Technologies Private Limited.
            </p>
          </div>

          {/* Kerala Districts (Col 1) */}
          <div className={styles.footerCol}>
            <h4>Kerala Wholesale Hubs</h4>
            <ul className={styles.footerLinks}>
              <li><Link href="/kerala/ernakulam">Ernakulam (Kochi / Mattancherry)</Link></li>
              <li><Link href="/kerala/kozhikode">Kozhikode (Valiyangadi)</Link></li>
              <li><Link href="/kerala/thiruvananthapuram">Thiruvananthapuram (Chalai)</Link></li>
              <li><Link href="/kerala/thrissur">Thrissur (Kuruppam Road)</Link></li>
              <li><Link href="/kerala/palakkad">Palakkad (Big Bazaar / Mandi)</Link></li>
              <li><Link href="/kerala/malappuram">Malappuram (Manjeri / Tirur)</Link></li>
              <li><Link href="/kerala/kollam">Kollam (Chinnakada / QAC)</Link></li>
              <li><Link href="/kerala">View All 14 Districts →</Link></li>
            </ul>
          </div>

          {/* Indian Languages */}
          <div className={styles.footerCol}>
            <h4>Indian Languages</h4>
            <ul className={styles.footerLinks}>
              <li><Link href="/sellers/ml">മലയാളം (Malayalam - Kerala)</Link></li>
              <li><Link href="/sellers/hi">हिन्दी (Hindi)</Link></li>
              <li><Link href="/sellers/ta">தமிழ் (Tamil)</Link></li>
              <li><Link href="/sellers/kn">ಕನ್ನಡ (Kannada)</Link></li>
              <li><Link href="/sellers/te">తెలుగు (Telugu)</Link></li>
              <li><Link href="/sellers/bn">বাংলা (Bengali)</Link></li>
              <li><Link href="/sellers/mr">मराठी (Marathi)</Link></li>
              <li><Link href="/sellers/gu">ગુજરાતી (Gujarati)</Link></li>
            </ul>
          </div>

          {/* Platform & Comparisons */}
          <div className={styles.footerCol}>
            <h4>Platform & Comparisons</h4>
            <ul className={styles.footerLinks}>
              <li><Link href="/compare">Why DukaaOn Is Unique</Link></li>
              <li><Link href="/compare#udaan">DukaaOn vs Udaan</Link></li>
              <li><Link href="/compare#indiamart">DukaaOn vs IndiaMART</Link></li>
              <li><Link href="/compare#marg-erp">DukaaOn vs Marg ERP</Link></li>
              <li><Link href="/compare#tally-prime">DukaaOn vs Tally Prime</Link></li>
              <li><Link href="/sellers#features">All ERP Modules</Link></li>
              <li><a href="https://www.dukaaon.in" target="_blank" rel="noopener noreferrer">Retailer App (dukaaon.in) ↗</a></li>
            </ul>
          </div>

          {/* Guides & Resources */}
          <div className={styles.footerCol}>
            <h4>Guides & Articles</h4>
            <ul className={styles.footerLinks}>
              <li><Link href="/articles/dukaaon-vs-udaan-indiamart-marg-comparison">Wholesale Software Comparison</Link></li>
              <li><Link href="/articles/why-kerala-wholesalers-choose-dukaaon-over-tally-marg">Tally vs DukaaOn in Kerala</Link></li>
              <li><Link href="/articles/kerala-b2b-wholesale-distribution-guide">Kerala 14 Districts B2B Guide</Link></li>
              <li><Link href="/articles/automating-gst-einvoicing-eway-bills-fmcg-distributors">GST & e-Way Bill Automation</Link></li>
              <li><Link href="/articles/direct-to-retail-d2r-guide-manufacturers">Direct-to-Retail (D2R) Playbook</Link></li>
              <li><Link href="/articles">All Knowledge Articles →</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className={styles.footerBottom}>
          <div>
            © {new Date().getFullYear()} DukaaOn (Sixn8 Technologies Pvt Ltd). All rights reserved.
          </div>
          <div style={{ display: 'flex', gap: '20px' }}>
            <Link href="/about" style={{ color: '#9ca3af', textDecoration: 'none' }}>About</Link>
            <Link href="/privacy-policy" style={{ color: '#9ca3af', textDecoration: 'none' }}>Privacy Policy</Link>
            <Link href="/terms-of-service" style={{ color: '#9ca3af', textDecoration: 'none' }}>Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
