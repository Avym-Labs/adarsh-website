import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { BookOpen, Lightbulb, Music2, Trophy } from "lucide-react";
import { ActivityCard } from "@/components/cards/activity-card";
import { ClassCard } from "@/components/cards/class-card";
import { InfoCard } from "@/components/cards/info-card";
import { TestimonialSlider } from "@/components/sections/testimonial-slider";
import { HomeHero } from "@/components/sections/home-hero";
import { NoticeTicker } from "@/components/sections/notice-ticker";
import { SectionHeading } from "@/components/sections/section-heading";
import { StatCounter } from "@/components/sections/stat-counter";
import { TeacherSpotlight } from "@/components/sections/teacher-spotlight";
import { PhotoTextRow } from "@/components/sections/photo-text-row";
import { Stagger } from "@/components/animations/stagger";
import { AsyncPageBoundary } from "@/components/layout/async-page-boundary";
import { aboutPageData } from "@/data/about";
import { homePageData } from "@/data/home";
import {
  getActivities,
  getAlumni,
  getClassTree,
  getContactSetting,
  getNotices,
  getPeople,
  getSocialLinks,
  getSiteSettings,
  getSiteStats,
  getTestimonials,
} from "@/lib/data/live";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home.metadata");
  return {
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("title"),
      description: t("description"),
      type: "website",
      images: [{ url: homePageData.heroImage, alt: t("imageAlt") }],
    },
  };
}

const iconById = {
  arts: Music2,
  sports: Trophy,
  innovation: Lightbulb,
} as const;

export default function HomePage() {
  return (
    <AsyncPageBoundary>
      <HomePageContent />
    </AsyncPageBoundary>
  );
}

async function HomePageContent() {
  const [t, tPerson, tAbout] = await Promise.all([
    getTranslations("home"),
    getTranslations("componentUI.person"),
    getTranslations("about"),
  ]);
  const fallbackAlumni = aboutPageData.alumni.map((alumnus, index) => ({
    id: alumnus.id,
    name: alumnus.name,
    batch: Number(alumnus.batch),
    achievement: tAbout(`alumni.${alumnus.achievementId}`),
    photo_url: alumnus.photo,
    display_order: index,
  }));
  const [
    peopleResult,
    alumniResult,
    classTreeResult,
    noticesResult,
    activitiesResult,
    testimonialsResult,
    settingsResult,
  ] = await Promise.all([
    getPeople(),
    getAlumni(fallbackAlumni),
    getClassTree(),
    getNotices(),
    getActivities(),
    getTestimonials(),
    getSiteSettings(),
  ]);
  const people = peopleResult.data;
  const alumni = alumniResult.data;
  const classTree = classTreeResult.data;
  const notices = noticesResult.data;
  const activities = activitiesResult.data;
  const testimonials = testimonialsResult.data;
  const settings = settingsResult.data;
  const useLiveCopy = settings !== null;
  const principal = people.find((person) => person.category === "principal");

  const classLabels: Record<number, { title: string; description: string }> = {
    9: {
      title: t("classes.grade9"),
      description: t("classes.grade9Description"),
    },
    10: {
      title: t("classes.grade10"),
      description: t("classes.grade10Description"),
    },
    11: {
      title: t("classes.grade11"),
      description: t("classes.grade11Description"),
    },
    12: {
      title: t("classes.grade12"),
      description: t("classes.grade12Description"),
    },
  };
  const stats = getSiteStats(settings, homePageData.stats).map((stat) => ({
    ...stat,
    label: t(`stats.${stat.id}`),
  }));
  const visibleTestimonials = testimonials.filter((item) => item.is_visible).slice(0, 3);
  const secondaryClasses = classTree.filter(
    (node) => (node.grade_level ?? Number(node.title.match(/\d+/)?.[0])) <= 10,
  );
  const higherSecondaryClasses = classTree.filter(
    (node) => (node.grade_level ?? Number(node.title.match(/\d+/)?.[0])) > 10,
  );
  const heroImage =
    settings?.hero_image_url.trim() ||
    (settingsResult.source === "supabase" ? "/school-placeholder.svg" : homePageData.heroImage);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "School",
    name: "Adarsh School",
    url: process.env.NEXT_PUBLIC_SITE_URL,
    image: heroImage,
    telephone: getContactSetting(settings, "phone"),
    email: getContactSetting(settings, "email"),
    address: getContactSetting(settings, "address"),
    sameAs: getSocialLinks(settings, []).flatMap(({ href }) => (href ? [href] : [])),
  };

  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <div aria-hidden="true" className="h-20" />
      <NoticeTicker notices={notices.filter((notice) => notice.is_pinned)} />
      <HomeHero
        eyebrow={t("hero.eyebrow")}
        headline={t("hero.headline")}
        description={t("hero.description")}
        imageSrc={heroImage}
        imageAlt={t("hero.imageAlt")}
        exploreLabel={t("hero.exploreClasses")}
        tourLabel={t("hero.takeTour")}
        scrollLabel={t("hero.scrollCue")}
      />

      <section id="welcome" className="section-shell py-12 md:py-16">
        {principal && (
          <PhotoTextRow
            image={{
              src: principal.photo_url || "/person-placeholder.svg",
              alt: t("welcome.imageAlt", { name: principal.name }),
            }}
            title={t("welcome.title")}
            text={`${principal.bio}\n\n${t("welcome.principalSignature", {
              name: principal.name,
              role: tPerson("categories.principal"),
            })}`}
            circular
            imageSize="compact"
          />
        )}
      </section>

      <section className="section-shell section-padding pt-0">
        <SectionHeading eyebrow={t("values.eyebrow")} title={t("values.heading")} />
        <Stagger className="mt-10 grid gap-5 md:grid-cols-3">
          <InfoCard
            icon={<BookOpen />}
            title={t("values.mottoTitle")}
            text={useLiveCopy && settings.motto.trim() ? settings.motto : t("values.mottoText")}
          />
          <InfoCard
            icon={<Lightbulb />}
            title={t("values.visionTitle")}
            text={useLiveCopy && settings.vision.trim() ? settings.vision : t("values.visionText")}
          />
          <InfoCard
            icon={<Trophy />}
            title={t("values.missionTitle")}
            text={
              useLiveCopy && settings.mission.trim() ? settings.mission : t("values.missionText")
            }
          />
        </Stagger>
      </section>

      <section className="bg-muted/60">
        <div className="section-shell section-padding">
          <SectionHeading title={t("stats.heading")} />
          <Stagger className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map((stat) => (
              <StatCounter
                key={stat.id}
                value={stat.value}
                suffix={stat.suffix}
                label={stat.label}
              />
            ))}
          </Stagger>

          {alumni.length > 0 && (
            <div className="mt-8">
              <p className="mx-auto max-w-2xl text-center text-fluid-base leading-relaxed text-muted-foreground">
                {tAbout("alumni.subtitle")}
              </p>
              <Stagger className="mt-6 grid gap-5 md:grid-cols-3">
              {alumni.map((alumnus) => (
                <article
                  key={alumnus.id}
                  className="group overflow-hidden rounded-[var(--radius-card)] border border-border bg-card shadow-soft-sm motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-translate-y-1.5 hover:shadow-soft-md"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                    <Image
                      src={alumnus.photo_url || "/person-placeholder.svg"}
                      alt={alumnus.name}
                      fill
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
                    />
                  </div>
                  <div className="p-5">
                    <p className="text-sm font-semibold text-secondary">
                      {alumnus.batch !== null &&
                        tAbout("alumni.batchLabel", { year: alumnus.batch })}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-card-foreground">
                      {alumnus.name}
                    </h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">
                      {alumnus.achievement}
                    </p>
                  </div>
                </article>
              ))}
              </Stagger>
            </div>
          )}
        </div>
      </section>

      <section className="section-shell section-padding">
        <SectionHeading title={t("classes.heading")} subtitle={t("classes.subtitle")} />
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="mb-5 text-xl font-bold text-primary">{t("classes.secondary")}</h3>
            <Stagger className="grid gap-4 sm:grid-cols-2">
              {secondaryClasses.map((classNode) => (
                <ClassCard
                  key={classNode.id}
                  classNode={{
                    ...classNode,
                    ...classLabels[
                      classNode.grade_level ?? Number(classNode.title.match(/\d+/)?.[0])
                    ],
                  }}
                />
              ))}
            </Stagger>
          </div>
          <div>
            <h3 className="mb-5 text-xl font-bold text-primary">{t("classes.higherSecondary")}</h3>
            <Stagger className="grid gap-4 sm:grid-cols-2">
              {higherSecondaryClasses.map((classNode) => (
                <ClassCard
                  key={classNode.id}
                  classNode={{
                    ...classNode,
                    ...classLabels[
                      classNode.grade_level ?? Number(classNode.title.match(/\d+/)?.[0])
                    ],
                  }}
                />
              ))}
            </Stagger>
          </div>
        </div>
      </section>

      <section className="bg-muted/60">
        <div className="section-shell section-padding">
          <SectionHeading
            title={t("extracurricular.heading")}
            subtitle={t("extracurricular.subtitle")}
          />
          <Stagger className="mt-10 grid gap-5 md:grid-cols-3">
            {homePageData.extracurriculars.map(({ id }) => {
              const Icon = iconById[id];
              return (
                <InfoCard
                  key={id}
                  icon={<Icon />}
                  title={t(`extracurricular.${id}Title`)}
                  text={t(`extracurricular.${id}Text`)}
                />
              );
            })}
          </Stagger>
        </div>
      </section>

      <TeacherSpotlight
        people={people.filter(
          (person) => person.category === "higher_secondary" || person.category === "secondary",
        )}
      />

      <section className="section-shell section-padding">
        <SectionHeading title={t("activities.heading")} subtitle={t("activities.subtitle")} />
        <Stagger className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {activities.slice(0, 3).map((activity) => (
            <ActivityCard key={activity.id} activity={activity} />
          ))}
        </Stagger>
      </section>

      <section className="bg-muted/60">
        <div className="section-shell section-padding">
          <SectionHeading title={t("testimonials.heading")} subtitle={t("testimonials.subtitle")} />
          <div className="mt-10">
            <TestimonialSlider testimonials={visibleTestimonials} />
          </div>
        </div>
      </section>
    </main>
  );
}
