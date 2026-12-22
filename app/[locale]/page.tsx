import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { ArrowRight, BookOpen, Lightbulb, Music2, Trophy } from "lucide-react";
import { ActivityCard } from "@/components/cards/activity-card";
import { ClassCard } from "@/components/cards/class-card";
import { InfoCard } from "@/components/cards/info-card";
import { GalleryGrid } from "@/components/sections/gallery-grid";
import { TestimonialSlider } from "@/components/sections/testimonial-slider";
import { HomeHero } from "@/components/sections/home-hero";
import { NoticeTicker } from "@/components/sections/notice-ticker";
import { SectionHeading } from "@/components/sections/section-heading";
import { StatCounter } from "@/components/sections/stat-counter";
import { PhotoTextRow } from "@/components/sections/photo-text-row";
import { Stagger } from "@/components/animations/stagger";
import { AsyncPageBoundary } from "@/components/layout/async-page-boundary";
import { homePageData } from "@/data/home";
import { Link } from "@/i18n/navigation";
import {
  getActivities,
  getAlumni,
  getClassTree,
  getContactSetting,
  getGalleryImages,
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
  const [
    t,
    tPerson,
    peopleResult,
    alumniResult,
    classTreeResult,
    noticesResult,
    activitiesResult,
    galleryResult,
    testimonialsResult,
    settingsResult,
  ] = await Promise.all([
    getTranslations("home"),
    getTranslations("componentUI.person"),
    getPeople(),
    getAlumni(),
    getClassTree(),
    getNotices(),
    getActivities(),
    getGalleryImages(),
    getTestimonials(),
    getSiteSettings(),
  ]);
  const people = peopleResult.data;
  const alumni = alumniResult.data;
  const teachers = people.filter(
    (person) => person.category === "higher_secondary" || person.category === "secondary",
  );
  const growingTogetherPeople = [
    ...teachers.map((teacher) => ({
      id: `teacher-${teacher.id}`,
      name: teacher.name,
      photoUrl: teacher.photo_url || "/person-placeholder.svg",
      badge: teacher.subject?.trim() || t("stats.teacherLabel"),
      detail:
        teacher.qualification?.trim() ||
        `${teacher.experience_years} ${tPerson("yearsExperience")}`,
    })),
    ...alumni.map((item) => ({
      id: `alumni-${item.id}`,
      name: item.name,
      photoUrl: item.photo_url || "/person-placeholder.svg",
      badge: item.batch
        ? t("stats.batchLabel", { year: item.batch })
        : t("stats.alumniLabel"),
      detail: item.achievement?.trim() || "",
    })),
  ].slice(0, 8);
  const classTree = classTreeResult.data;
  const notices = noticesResult.data;
  const activities = activitiesResult.data;
  const galleryImages =
    galleryResult.source === "supabase"
      ? galleryResult.data.slice(0, 6)
      : activities.slice(0, 6).map((activity) => ({
          src: activity.cover_url,
          alt: activity.title,
        }));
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

          {growingTogetherPeople.length > 0 && (
            <div className="mt-12">
              <h3 className="text-center text-lg font-semibold text-primary">
                {t("stats.peopleHeading")}
              </h3>
              <Stagger className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {growingTogetherPeople.map((member) => (
                  <article
                    key={member.id}
                    className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-card shadow-soft-sm"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                      <Image
                        src={member.photoUrl}
                        alt={member.name}
                        fill
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                        className="object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <p className="text-xs font-semibold text-secondary">{member.badge}</p>
                      <h4 className="mt-1 text-base font-bold text-card-foreground">
                        {member.name}
                      </h4>
                      {member.detail && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {member.detail}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </Stagger>
              <div className="mt-8 text-center">
                <Link
                  href="/teachers"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-background px-6 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  <span>{t("stats.viewTeam")}</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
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

      {galleryImages.length > 0 && (
        <section className="section-shell section-padding">
          <SectionHeading title={t("gallery.heading")} subtitle={t("gallery.subtitle")} />
          <div className="mt-10">
            <GalleryGrid images={galleryImages} />
          </div>
          <div className="mt-8 text-center">
            <Link
              href="/gallery"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-6 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <span>{t("gallery.viewAll")}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
