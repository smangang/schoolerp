'use client'
import Link from 'next/link'
import { Message } from '@/components/message'
import { Button, buttonVariants } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { deleteQuiz, shareQuiz } from '../actions'

/** Only its teacher changes or copies a quiz. */
export function QuizButtons({ id, title, shared, own }: { id: string; title: string; shared: boolean; own: boolean }) {
  const { message, pending, run } = useAction()
  return (
    <div className="mt-5 space-y-3">
      <div className="flex flex-wrap gap-3">
        <Button variant={shared ? 'outline' : 'default'} disabled={pending} onClick={() => run(() => shareQuiz(id, !shared))}>{shared ? 'Hide from students' : 'Share with students'}</Button>
        {own && <Link href={`/quizzes/${id}/edit`} className={buttonVariants({ variant: 'outline' })}>Change</Link>}
        {own && <Link href={`/quizzes/new?from=${id}`} className={buttonVariants({ variant: 'outline' })}>Copy</Link>}
        <Button variant="outline" className="text-destructive" disabled={pending} onClick={() => {
          if (window.confirm(`Delete “${title}” and all its scores?`)) run(() => deleteQuiz(id))
        }}>Delete</Button>
      </div>
      <Message message={message} />
    </div>
  )
}
