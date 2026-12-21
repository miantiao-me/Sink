import { SiX } from '@icons-pack/react-simple-icons'
import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { siteContainerClassName } from '@/components/home/SiteChrome'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import testimonials from '@/data/testimonials.json'
import { cn } from '@/lib/utils'

interface Testimonial {
  id: string
  name: string
  username: string
  content: string
  url: string
  verified: boolean
  date: string
}

const typedTestimonials = testimonials as Testimonial[]
// 1 featured (2-col) + 7 standard = 9 cells (3 full rows on desktop lg:grid-cols-3).
const COLLAPSED_COUNT = 8

export function HomeTestimonials() {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const hasMore = typedTestimonials.length > COLLAPSED_COUNT
  const visible = expanded ? typedTestimonials : typedTestimonials.slice(0, COLLAPSED_COUNT)

  return (
    <section className="relative w-full">
      <div className={`${siteContainerClassName} px-4 sm:px-3`}>
        <div className="flex flex-col items-center justify-between gap-4 px-4 py-8 text-center sm:flex-row sm:px-6 sm:text-left md:py-10">
          <div className="space-y-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
              {t('home.testimonials.title')}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              {t('home.testimonials.subtitle')}
            </p>
          </div>

          {hasMore ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="home-testimonials-grid"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {expanded
                ? t('home.testimonials.show_less')
                : t('home.testimonials.show_all', { count: typedTestimonials.length })}
              {expanded ? (
                <Minus aria-hidden="true" className="size-4 text-muted-foreground" />
              ) : (
                <Plus aria-hidden="true" className="size-4 text-muted-foreground" />
              )}
            </button>
          ) : null}
        </div>

        <div
          id="home-testimonials-grid"
          className="grid gap-px border-t border-border/75 bg-border/75 sm:grid-cols-2 lg:grid-cols-3"
        >
          {visible.map((testimonial, index) => {
            const featured = index === 0
            return (
              <figure
                key={testimonial.id}
                className={cn(
                  'group relative flex min-w-0 flex-col gap-3 bg-sidebar p-5 transition-colors hover:bg-background sm:p-6',
                  featured && 'sm:col-span-2',
                )}
              >
                <figcaption className="flex min-w-0 items-center gap-3">
                  <Avatar
                    className={cn(
                      'shrink-0 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10',
                      featured ? 'size-10' : 'size-8',
                    )}
                  >
                    <AvatarImage
                      alt={testimonial.name}
                      src={`https://unavatar.webp.se/x/${testimonial.username}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <AvatarFallback>{testimonial.name.slice(0, 2)}</AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span
                        className={cn(
                          'truncate font-medium text-foreground',
                          featured ? 'text-[15px]' : 'text-sm',
                        )}
                      >
                        {testimonial.name}
                      </span>
                      {testimonial.verified ? (
                        <svg
                          className="size-3.5 shrink-0 text-info"
                          viewBox="0 0 22 22"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z" />
                        </svg>
                      ) : null}
                    </div>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      @{testimonial.username}
                    </span>
                  </div>

                  <a
                    href={testimonial.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${testimonial.name} (@${testimonial.username})`}
                    className="-me-2 grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <SiX aria-hidden="true" className="size-3.5" />
                  </a>
                </figcaption>

                <blockquote
                  cite={testimonial.url}
                  className={cn(
                    'text-pretty whitespace-pre-line text-foreground/90',
                    featured
                      ? 'text-lg leading-snug font-medium tracking-tight sm:text-xl'
                      : 'text-sm leading-relaxed',
                  )}
                >
                  {testimonial.content}
                </blockquote>
              </figure>
            )
          })}
        </div>
      </div>
    </section>
  )
}
