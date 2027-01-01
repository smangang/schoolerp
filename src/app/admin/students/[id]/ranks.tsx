import { getRanks, rankText } from './ranks-data'

/** Under the name: the newest year in which the student was among the first of the class. */
export async function MeritLine({ studentId }: { studentId: string }) {
  const merit = (await getRanks(studentId)).find((row) => row.merit)
  return merit ? <p className="mt-2 inline-block rounded-md bg-signal px-3 py-1 font-semibold text-signal-foreground">Merit student {merit.year}, {rankText(merit)}</p> : null
}

/** The rank in each published school year. */
export async function Ranks({ studentId }: { studentId: string }) {
  const ranks = await getRanks(studentId)
  if (!ranks.length) return null
  return (
    <section aria-labelledby="ranks">
      <h2 id="ranks" className="text-xl font-bold">Ranks</h2>
      <ul>
        {ranks.map((row) => (
          <li key={row.year} className="border-t py-1.5 first:border-t-0">
            <span className="font-semibold">{row.year}{row.merit && ', merit student'}</span>
            <span className="block">Rank {row.rank} of {row.class_size}, {row.score}%</span>
            <span className="block text-muted-foreground">{row.class_name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
