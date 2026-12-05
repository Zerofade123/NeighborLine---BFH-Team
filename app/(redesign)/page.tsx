import { Landing } from "./_landing/Landing";

/**
 * "/". Signed out: the landing page. Signed in: the Matches inbox is home, so Landing sends the
 * person there (it shows the landing skeleton while the session loads, never the wrong page).
 */
export default function HomePage() {
  return <Landing />;
}
