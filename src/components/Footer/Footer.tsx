import styles from "./Footer.module.scss";

const LINKS = [
  ["Terms of Service", "https://buttery.technology/terms"],
  ["Privacy Policy", "https://buttery.technology/privacy"],
  ["Content Policy", "https://buttery.technology/content-policy"],
] as const;

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.bottomRow}>
        <span>
          © {new Date().getFullYear()}{" "}
          <a href="https://buttery.technology" target="_blank" rel="noreferrer">
            Buttery Technology, Inc.
          </a>
        </span>
        {LINKS.map(([label, href]) => (
          <a key={href} href={href} target="_blank" rel="noreferrer">
            {label}
          </a>
        ))}
        <a href="mailto:report@buttery.technology">Report content</a>
      </div>
    </footer>
  );
}

export default Footer;
