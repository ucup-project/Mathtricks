import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { UserMenu } from '../components/UserMenu';
import { useApp } from '../context/AppContext';

interface TermsSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const TERMS_SECTIONS: TermsSection[] = [
  {
    title: '1. Acceptance of Terms',
    paragraphs: [
      'By accessing the website, creating an account, watching free preview lessons, or unlocking Lifetime Access on MathTricks, you confirm that you have read, understood, and agreed to be bound by these Terms of Service.',
      'If you use MathTricks on behalf of an organization or school, you represent that you have the authority to bind that entity to these terms.',
    ],
  },
  {
    title: '2. User Accounts & Email / Google Authentication',
    paragraphs: [
      'Account access on MathTricks uses official authentication via Email & Password or Google OAuth. Each account is intended for personal learning by a single individual.',
    ],
    bullets: [
      'You are responsible for keeping your password and connected Email or Google account credentials secure.',
      'Sharing paid accounts publicly, renting access, or reselling Lifetime Member accounts to third parties is strictly prohibited.',
      'We reserve the right to restrict or suspend accounts found abusing the platform or violating these terms.',
    ],
  },
  {
    title: '3. Free Previews, Pay-What-You-Want Support & Lifetime Access',
    paragraphs: [
      'MathTricks offers selected free preview tricks that anyone can watch immediately. To unlock all modules, full video lessons, and daily new tricks with no recurring monthly fee, you can make a one-time pay-what-you-want support payment in US Dollars ($1 USD minimum).',
    ],
    bullets: [
      'Lifetime Access covers all current modules and video tricks plus future daily trick updates for the operational lifetime of the MathTricks platform.',
      'Lifetime Member status is permanently tied to the account used during checkout.',
      'Existing Lifetime Members are welcome to leave additional voluntary support anytime ($1 USD minimum) via the Support Us button in the learning workspace.',
    ],
  },
  {
    title: '4. Dodo Payments USD Checkout & Refund Policy',
    paragraphs: [
      'All payments are processed securely in USD through Dodo Payments as our Merchant of Record (supporting major Credit/Debit Cards, Apple Pay, Google Pay, and local methods, with applicable local sales tax/VAT handled automatically). Lifetime Member access is activated automatically once your payment is confirmed.',
    ],
    bullets: [
      'Because MathTricks provides instant digital access to the entire video library upon payment confirmation, completed orders are generally non-refundable.',
      'If a technical issue occurs — such as a duplicate charge or a confirmed payment whose access does not unlock within 24 hours — please contact our support team with your Order ID and receipt so we can resolve it or issue a valid refund.',
    ],
  },
  {
    title: '5. Intellectual Property & Usage Limits',
    paragraphs: [
      'All video lessons, curriculum structure, practice answers, logos, and interface designs on MathTricks are protected by copyright and licensed strictly for personal, non-commercial study.',
    ],
    bullets: [
      'You may not download videos without authorization, screen-record lessons for redistribution, or mirror private video links on external platforms.',
      'Using MathTricks materials for commercial resale, paid third-party courses, or public redistribution without written permission is prohibited.',
    ],
  },
  {
    title: '6. Service Availability & Content Updates',
    paragraphs: [
      'We strive to keep MathTricks fast, reliable, and accessible worldwide across all modern devices. Temporary interruptions may occasionally occur due to scheduled maintenance or third-party infrastructure providers.',
      'MathTricks reserves the right to add, improve, or reorganize lessons to maintain high educational quality.',
    ],
  },
  {
    title: '7. Updates to Terms & Official Contact',
    paragraphs: [
      'MathTricks may update these Terms of Service from time to time to reflect service improvements or legal requirements. The latest version will always be published on this page.',
      'If you have questions about these terms, need account assistance, or want to verify a Dodo Payments USD transaction, please reach out to us at support@mathtricks.app.',
    ],
  },
];

export function TermsPage() {
  const { user, openAuthModal } = useApp();

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-zinc-100 flex flex-col">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-800/80 bg-[#09090B]/55 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-6">
          <BrandLogo compactMobile />

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user && (
              <Link
                to="/learn"
                className="hidden sm:inline-flex items-center rounded-lg border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm px-3 py-2 text-[13px] font-semibold text-zinc-200 hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap"
              >
                Back to Workspace
              </Link>
            )}
            <UserMenu compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 py-10 sm:py-14">
        <div className="mb-6">
          <Link
            to={user ? '/learn' : '/'}
            className="inline-flex items-center gap-1.5 text-[13px] sm:text-[15px] font-medium text-zinc-400 hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{user ? 'Back to Learning Workspace' : 'Back to Home'}</span>
          </Link>
        </div>

        {/* Title Card */}
        <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-emerald-400">
            <FileText className="h-4 w-4" />
            <span>Legal Document</span>
          </div>
          <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-100">
            Terms &amp; Conditions (Terms of Service)
          </h1>
          <p className="mt-2.5 text-[15px] text-zinc-400 leading-relaxed">
            Applies to all users and Lifetime Members of the{' '}
            <span className="text-zinc-200 font-semibold">MathTricks</span> learning platform.
            Last updated: December 2026.
          </p>
        </section>

        {/* Sections */}
        <div className="mt-6 space-y-4">
          {TERMS_SECTIONS.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-zinc-800/90 bg-[#111217]/75 backdrop-blur-sm p-5 sm:p-7"
            >
              <h2 className="text-base sm:text-lg font-bold text-zinc-100">{section.title}</h2>
              <div className="mt-3 space-y-3 text-[15px] text-zinc-300 leading-relaxed">
                {section.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              {section.bullets && section.bullets.length > 0 && (
                <ul className="mt-3.5 space-y-2 border-t border-zinc-800/80 pt-3.5 text-[15px] text-zinc-400 leading-relaxed list-disc pl-5">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.05] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[15px] font-semibold text-zinc-100">
                Ready to master fast math tricks?
              </p>
              <p className="mt-0.5 text-[13px] text-zinc-400">
                Watch free previews immediately or unlock lifetime access with pay-what-you-want USD support.
              </p>
            </div>
          </div>
          {user ? (
            <Link
              to="/learn"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-5 py-2.5 text-[13px] sm:text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Go to Workspace
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('/learn')}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-5 py-2.5 text-[13px] sm:text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In &amp; Start Learning
            </button>
          )}
        </div>
      </main>

      <footer className="border-t border-zinc-800/80 bg-[#09090B]/60 py-8">
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 sm:px-6 text-[13px] text-zinc-400">
          <span>© 2026 MathTricks. All rights reserved.</span>
          <div className="flex items-center gap-5">
            {!user && (
              <Link to="/" className="hover:text-zinc-200 transition-colors">
                Home
              </Link>
            )}
            {user ? (
              <Link to="/learn" className="text-emerald-400 hover:text-emerald-300 transition-colors font-medium">
                Learning Workspace
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('/learn')}
                className="text-emerald-400 hover:text-emerald-300 transition-colors font-medium"
              >
                Start Learning
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
