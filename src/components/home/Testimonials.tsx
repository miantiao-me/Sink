import { useTranslation } from 'react-i18next'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Card, CardContent } from '@/components/ui/card'
import testimonials from '@/data/testimonials.json'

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

export function HomeTestimonials() {
  const { t } = useTranslation()

  return (
    <section className="space-y-6">
      <div className="mx-auto max-w-xl space-y-1.5 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
          {t('home.testimonials.title')}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">
          {t('home.testimonials.subtitle')}
        </p>
      </div>

      <div className="-m-0.5 columns-1 gap-3 sm:columns-2 lg:columns-3">
        {typedTestimonials.map((testimonial) => (
          <div key={testimonial.id} className="break-inside-avoid p-0.5 pb-3.5">
            <a
              href={testimonial.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${testimonial.name} (@${testimonial.username})`}
              className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Card size="sm" className="transition-colors hover:bg-accent/50">
                <CardContent className="grid grid-cols-[auto_1fr] gap-3">
                  <Avatar className="size-8">
                    <AvatarImage
                      alt={testimonial.name}
                      src={`https://unavatar.webp.se/x/${testimonial.username}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <AvatarFallback>{testimonial.name.slice(0, 2)}</AvatarFallback>
                  </Avatar>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <h3 className="truncate text-sm font-medium">{testimonial.name}</h3>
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

                    <blockquote className="mt-2.5">
                      <p className="text-sm text-pretty text-foreground/90">
                        {testimonial.content}
                      </p>
                    </blockquote>
                  </div>
                </CardContent>
              </Card>
            </a>
          </div>
        ))}
      </div>
    </section>
  )
}
