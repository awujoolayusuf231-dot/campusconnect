import { ArrowRight, BookOpen, BriefcaseBusiness, MessageCircle, UsersRound } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { PublicLayout } from "@/pages/public/PublicLayout";
import { usePublicSettings } from "@/lib/publicSettings";
import { useAuth } from "@/features/auth/AuthProvider";

export function HomePage() {
  const s = usePublicSettings().data;
  const { session } = useAuth();
  if (session) return <Navigate to="/app" replace />;
  return (
    <PublicLayout wide>
      <div className="space-y-16 py-2 sm:space-y-20 sm:py-6">
        <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_70px_rgba(35,24,20,0.08)] sm:rounded-3xl">
          <div className="grid lg:min-h-[500px] lg:grid-cols-[1.05fr_0.95fr]">
            <div className="relative z-10 px-5 py-6 sm:px-8 sm:py-9 lg:flex lg:flex-col lg:justify-center lg:px-10 lg:py-11">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary-border bg-primary-soft px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-primary sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                Mission • Purpose • Opportunity
              </span>
              <h1 className="mt-5 max-w-xl text-[2rem] font-black leading-[1.06] tracking-[-0.055em] text-fg sm:mt-6 sm:text-5xl lg:text-[3.5rem]">
                Connect. Learn. <span className="text-primary">Collaborate. Grow.</span>
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-6 text-muted sm:mt-5 sm:text-lg sm:leading-8">
                Our mission is to connect students across institutions in a supportive digital community where they can learn, collaborate, discover opportunities, and grow together.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row">
                {s?.registration_open === false
                  ? <p className="rounded-2xl border border-line bg-bg px-4 py-3 text-sm leading-6 text-muted">New registrations are paused right now. Existing students can still log in.</p>
                  : <Link className="interactive-lift inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(197,43,58,0.22)] transition hover:bg-primary-hover" to="/register">Join the community <ArrowRight size={17} aria-hidden="true" /></Link>}
                <Link className="interactive-lift inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-white px-5 py-3 text-sm font-bold text-fg transition hover:border-[#dfb8bd] hover:bg-primary-soft" to="/login">Log in</Link>
              </div>
              <p className="mt-5 text-xs leading-5 text-muted">A trusted digital home for students across universities, polytechnics, and other higher-education institutions.</p>
            </div>

            <div className="relative flex flex-col bg-primary-deep lg:min-h-full">
              <div className="relative min-h-[230px] overflow-hidden sm:min-h-[290px] lg:absolute lg:inset-0">
                <img
                  src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=75"
                  srcSet={[
                    "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=640&q=72 640w",
                    "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=960&q=75 960w",
                    "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1280&q=75 1280w",
                    "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1600&q=75 1600w",
                  ].join(", ")}
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  alt=""
                  loading="eager"
                  decoding="async"
                  className="hero-image absolute inset-0 h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#311014]/75 via-[#4c0d13]/10 to-[#4c0d13]/10" />
              </div>
              <div className="interactive-surface relative z-10 mx-4 mb-4 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-xl backdrop-blur-md sm:p-4 lg:absolute lg:inset-x-8 lg:bottom-8 lg:mx-0 lg:mb-0 lg:max-w-sm lg:p-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary sm:h-10 sm:w-10"><UsersRound size={20} aria-hidden="true" /></span>
                  <div>
                    <p className="text-sm font-extrabold text-fg">Your campus community</p>
                    <p className="mt-1 text-xs leading-5 text-muted">A place to find your people and make campus feel a little closer.</p>
                  </div>
                </div>
                <div className="mt-4 hidden flex-wrap gap-2 border-t border-line pt-4 lg:flex">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-fg"><MessageCircle size={14} className="text-primary" aria-hidden="true" /> Conversations</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-fg"><BookOpen size={14} className="text-primary" aria-hidden="true" /> Communities</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-fg"><BriefcaseBusiness size={14} className="text-primary" aria-hidden="true" /> Opportunities</span>
                </div>
                <Link to="/mission" className="mt-4 hidden min-h-10 items-center gap-2 rounded-xl bg-primary px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:inline-flex">
                  Read our mission <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl space-y-8">
          <header className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.17em] text-primary">Mission · Purpose · Opportunity</p>
            <h2 className="mt-3 text-2xl font-black leading-tight tracking-[-0.035em] text-fg sm:text-4xl">A campus journey with room to grow.</h2>
            <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
              CampusConnect is a student-focused social media platform built to bring campus life into one connected digital community. It gives students a place to connect, share ideas, learn together, discover opportunities and build meaningful relationships beyond the classroom.
            </p>
          </header>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { title: "Our Mission", body: "To connect students across institutions and create a supportive digital community where they can learn, share knowledge, collaborate, discover opportunities and grow together." },
              { title: "Our Purpose", body: "Student life should be about more than lectures and examinations. Students have knowledge to share, talents to develop, ideas to explore and relationships to build. CampusConnect brings social interaction, learning, collaboration and campus community experiences together in one place." },
              { title: "The Opportunity", body: "Build networks beyond your classroom through peer learning, academic discussions, project collaboration, communities, events, competitions, mentorship and opportunities to showcase your skills and achievements." },
            ].map(({ title, body }) => (
              <article key={title} className="interactive-surface rounded-2xl border border-line bg-white p-4 shadow-[0_8px_24px_rgba(35,24,20,0.04)] sm:p-5">
                <h3 className="font-extrabold text-fg">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-muted">{body}</p>
              </article>
            ))}
          </div>
          <div className="grid gap-4 rounded-2xl border border-primary-border bg-primary-soft p-4 sm:p-5 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-black text-fg">Why students should join</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
                <li>Connect with students who share your interests and goals.</li>
                <li>Share knowledge, ask questions and learn together.</li>
                <li>Find collaborators for assignments, projects and ideas.</li>
                <li>Discover campus communities, events, competitions and opportunities.</li>
                <li>Showcase your skills, interests and achievements.</li>
              </ul>
            </div>
            <div className="md:border-l md:border-[#edd9da] md:pl-6">
              <h3 className="text-lg font-black text-fg">The bigger vision</h3>
              <p className="mt-3 text-sm leading-6 text-muted">We want CampusConnect to become a trusted digital home for students across universities, polytechnics and other higher-education institutions—helping them feel connected, informed, supported and empowered to make more of their student experience.</p>
              <p className="mt-3 font-bold text-primary">Your campus journey is bigger when you grow together. Join the community.</p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.17em] text-primary">Campus life, more connected</p>
            <h2 className="mt-3 text-2xl font-black leading-tight tracking-[-0.035em] text-fg sm:text-4xl">Everything you need to feel at home on campus.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-muted sm:text-base sm:leading-7">CampusConnect brings student conversations, communities, and useful opportunities together in one welcoming space.</p>
          </div>
          <div className="mt-8 grid gap-4 text-left sm:grid-cols-3">
            {[
              { icon: UsersRound, title: "Meet your people", body: "Discover and connect with students who share your campus and interests." },
              { icon: MessageCircle, title: "Join the conversation", body: "Share ideas, follow campus updates, and keep up with your community." },
              { icon: BriefcaseBusiness, title: "Find what’s next", body: "Explore opportunities and make room for your next big step." },
            ].map(({ icon: Icon, title, body }) => <article key={title} className="feature-card interactive-surface interactive-lift h-full rounded-2xl border border-line bg-white p-4 shadow-[0_8px_24px_rgba(35,24,20,0.04)] sm:p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-tint text-primary"><Icon size={20} aria-hidden="true" /></span>
              <h3 className="mt-5 font-extrabold text-fg">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
            </article>)}
          </div>
          <div className="mt-7 text-center">
            <Link to="/features" className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">Explore CampusConnect <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
