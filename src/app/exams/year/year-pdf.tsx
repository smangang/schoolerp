import 'server-only'
import type { ReactNode } from 'react'
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatDate } from '@/lib/dates'
import { gradeFor, percent } from '@/lib/exams'
import { INK, RED, RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'
import { division, hasLetter, LETTER, nextClass, passRule, showYearMark, subjectPercent, yearOutcome, type YearResults, type YearRow } from '@/lib/year-report'

export type CardStudent = YearRow & { photo: PdfImage | null }
interface Props {
  year: string
  section: string
  /** Null while it is a draft. */
  published: string | null
  school: SiteInfo
  logo: PdfImage | null
  /** main stands out on white, and tint is a pale form of it. */
  colors: { main: string; tint: string }
  signature: { picture: PdfImage; name: string | null } | null
}

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 10, color: INK, paddingVertical: 28, paddingHorizontal: 36 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  bold: { fontWeight: 700 },
  title: { marginTop: 10, marginBottom: 10, paddingVertical: 5, paddingHorizontal: 10, color: '#ffffff', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700 },
  band: { marginTop: 10, paddingVertical: 7, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 },
  table: { marginTop: 10, borderWidth: 0.75, borderColor: RULE },
  line: { flexDirection: 'row', borderTopWidth: 0.5, borderColor: RULE },
  right: { textAlign: 'right', paddingHorizontal: 3 },
  signs: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 'auto', paddingTop: 12 },
  sign: { width: 150, alignItems: 'center' },
  small: { fontSize: 8 },
})

const Detail = ({ label, children }: { label: string; children: ReactNode }) => <View style={{ flexDirection: 'row' }}><Text style={{ width: 84 }}>{label}</Text><Text style={[s.bold, { flex: 1 }]}>{children}</Text></View>
const Fact = ({ label, children }: { label: string; children: ReactNode }) => <View style={{ alignItems: 'flex-end' }}><Text style={{ fontSize: 9 }}>{label}</Text><Text style={{ fontSize: 13, fontWeight: 700 }}>{children}</Text></View>

const PLOT = 56
/** The total of each exam in percent, side by side. */
function Bars({ exams, student, color }: { exams: YearResults['exams']; student: YearRow; color: string }) {
  const bars = exams.flatMap((exam) => { const of = student.totals[exam.id], value = of && percent(of.total, of.maximum); return value === null || value === undefined ? [] : [{ ...exam, value: Math.floor(value) }] })
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.bold}>All subjects together, in each exam</Text>
      <View style={{ flexDirection: 'row', marginTop: 4, borderBottomWidth: 0.75, borderColor: RULE }}>
        {bars.map(({ id, value }) => (
          <View key={id} style={{ flex: 1, height: PLOT + 14, alignItems: 'center', justifyContent: 'flex-end' }}>
            <Text style={[s.bold, { fontSize: 9 }]}>{value}%</Text>
            <View style={{ width: 20, height: Math.max(1, (PLOT * value) / 100), backgroundColor: color, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>{bars.map(({ id, name }) => <Text key={id} style={{ flex: 1, textAlign: 'center', paddingHorizontal: 2, paddingTop: 2, fontSize: bars.length > 4 ? 6.5 : 8 }}>{name}</Text>)}</View>
    </View>
  )
}

function Card({ year, section, published, school, logo, colors, signature, rules, exams, subjects, student }: Props & Omit<YearResults, 'students'> & { student: CardStudent }) {
  const complete = !student.missing && student.full !== null
  const taken = subjects.filter(({ key }) => student.subjects[key] && (student.subjects[key].full !== null || student.subjects[key].missing))
  // Without any practical, a column for it would stay empty.
  const types = (['Theory', 'Practical'] as const).filter((type) => type === 'Theory' || taken.some(({ parts }) => parts.some((part) => part.type === type)))
  const split = types.length > 1
  const last = rules.show_grades || rules.show_division
  const yearWidth = split ? 42 : 52, lastWidth = last ? 40 : 0
  const room = 523 - 1.5 - (split ? 3 : 1) * yearWidth - lastWidth
  const width = Math.min(split ? 50 : 76, (room - (exams.length > 4 ? 84 : 112)) / (exams.length * types.length))
  const markSize = width < 24 ? 6.5 : width < 34 ? 8 : 9.5
  // Fewer subjects get more air, so that the page is filled.
  const padding = taken.length > 10 ? 2 : taken.length > 8 ? 3.5 : taken.length > 6 ? 5.5 : 7.5
  // The full marks stand at the top of a column if they are the same all the way down, and otherwise beside each mark.
  const fulls = Object.fromEntries(exams.flatMap(({ id }) => types.map((type) => {
    const all = new Set(taken.flatMap(({ key, parts }) => parts.filter((part) => part.type === type).flatMap(({ subject_id }) => student.subjects[key].parts[subject_id]?.exams[id]?.max ?? [])))
    return [`${id}-${type}`, all.size === 1 ? [...all][0] : null]
  })))
  const below = taken.some(({ key, parts }) => { const line = student.subjects[key]; return !line.missing && (!line.passed || parts.some(({ subject_id, pass }) => { const marks = line.parts[subject_id]?.marks; return marks != null && marks < pass })) })
  const extra = taken.some(({ key }) => !student.subjects[key].counted && !student.subjects[key].missing)
  const marks = taken.flatMap(({ key }) => Object.values(student.subjects[key].parts).flatMap((part) => Object.values(part.exams)))
  const notes = [
    split && 'Th.: theory. P/I: practical or internal marks.',
    below && '* Below the pass mark.', extra && '† Extra subject, not in the total.',
    marks.some(({ status }) => status === 'Absent') && 'Ab: absent.', marks.some(({ status }) => status === 'Exempt') && 'Ex: exempt.', marks.some(({ status }) => status === null) && '?: not entered.',
    rules.show_division && taken.some(({ key }) => hasLetter(student.subjects[key])) && `L: letter marks, for ${LETTER}% or more.`,
  ].filter(Boolean).join('  ')
  const outcome = yearOutcome(student), next = nextClass(student), grade = division(student)
  const attendance = student.days ? percent(student.came, student.days)! : null
  const areas = rules.activities
  const head = (text: string) => <Text style={[s.right, { width: yearWidth }]}>{text}</Text>
  return (
    <Page size="A4" style={s.page}>
      <View style={s.row}>
        <SchoolHead school={school} logo={logo} />
        {school.affiliation && <Text style={{ maxWidth: 170, textAlign: 'right', fontSize: 9 }}>{school.affiliation}</Text>}
      </View>
      <View style={[s.title, { backgroundColor: colors.main }]}>
        <Text style={{ fontSize: 14 }}>Report card for the year{!published && ' (draft, not published)'}</Text>
        <Text style={{ fontSize: 12 }}>{year}</Text>
      </View>

      <View style={[s.row, { alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{student.full_name}</Text>
          <Detail label="Class">{section}{student.roll_no && `, roll no. ${student.roll_no}`}</Detail>
          <Detail label="Admission no.">{student.admission_no}</Detail>
          {student.guardian_name && <Detail label="Child of">{student.guardian_name}</Detail>}
          {student.dob && <Detail label="Born">{formatDate(student.dob)}</Detail>}
        </View>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
        {student.photo && <Image src={student.photo} style={{ width: 58, height: 70, objectFit: 'cover', borderWidth: 0.75, borderColor: RULE }} />}
      </View>

      <View style={[s.band, { backgroundColor: colors.tint }]} wrap={false}>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: 700, color: outcome === 'Not passed' ? RED : colors.main }}>{outcome}</Text>
          {next && <Text style={s.bold}>{next}</Text>}
        </View>
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {complete && rules.show_total && <><Fact label="Total">{student.total} of {student.full}</Fact><Fact label="Percentage">{student.score}%</Fact></>}
          {rules.show_division && grade && <Fact label="Division">{grade.replace(' division', '')}</Fact>}
          {rules.show_rank && student.rank !== null && <Fact label="Rank in class">{student.rank} of {student.class_size}</Fact>}
          {attendance !== null && <Fact label="Attendance">{attendance}%</Fact>}
        </View>
      </View>

      <View style={s.table}>
        <View style={[s.bold, { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 3, backgroundColor: colors.tint, fontSize: 9 }]} fixed>
          <Text style={{ flex: 1, paddingHorizontal: 5 }}>Subject</Text>
          {exams.map(({ id, name, weight }) => (
            <View key={id} style={{ width: width * types.length, fontSize: width < 24 ? 7 : 8.5 }}>
              <Text style={{ textAlign: 'right', paddingHorizontal: 3 }}>{name}</Text>
              <Text style={{ textAlign: 'right', paddingHorizontal: 3, fontWeight: 400 }}>counts {weight}%</Text>
              <View style={{ flexDirection: 'row', fontWeight: 400, fontSize: width < 24 ? 6.5 : 8 }}>
                {types.map((type) => <Text key={type} style={[s.right, { width }]}>{[split && (type === 'Theory' ? 'Th.' : 'P/I'), fulls[`${id}-${type}`] && (split ? `/${fulls[`${id}-${type}`]}` : `out of ${fulls[`${id}-${type}`]}`)].filter(Boolean).join(' ')}</Text>)}
              </View>
            </View>
          ))}
          <View style={{ width: (split ? 3 : 1) * yearWidth }}>
            <Text style={{ textAlign: 'right', paddingHorizontal: 3 }}>{split ? 'Result for the year' : 'Year'}</Text>
            {split && <View style={{ flexDirection: 'row', fontWeight: 400, fontSize: 8 }}>{head('Theory')}{head('P/I')}{head('Total')}</View>}
          </View>
          {last && <Text style={[s.right, { width: lastWidth }]}>{rules.show_grades ? 'Grade' : 'Letter'}</Text>}
        </View>
        {taken.map((subject) => {
          const line = student.subjects[subject.key]
          const of = (type: string) => subject.parts.find((part) => part.type === type && line.parts[part.subject_id])
          const mark = (type: string) => {
            const part = of(type), got = part && line.parts[part.subject_id].marks
            if (!part || line.missing || got === null || got === undefined) return <Text style={[s.right, { width: yearWidth }]} />
            const low = got < part.pass
            return <Text style={[s.right, { width: yearWidth }, low ? { color: RED, fontWeight: 700 } : {}]}>{low && '*'}{got}<Text style={{ fontSize: 7 }}>/{part.full}</Text></Text>
          }
          return (
            <View key={subject.key} style={[s.line, { paddingVertical: padding, alignItems: 'center' }]} wrap={false}>
              <Text style={{ flex: 1, paddingHorizontal: 5 }}>{subject.name}{!line.counted && !line.missing && ' †'}</Text>
              {exams.map(({ id }) => types.map((type) => {
                const part = of(type), one = part && line.parts[part.subject_id].exams[id]
                return <Text key={`${id}-${type}`} style={[s.right, { width, fontSize: markSize }]}>{part ? showYearMark(one) : ''}{one?.status === 'Marked' && !fulls[`${id}-${type}`] && (width < 40 ? <Text style={{ fontSize: 6 }}>{`\n/${one.max}`}</Text> : `/${one.max}`)}</Text>
              }))}
              {split && <>{mark('Theory')}{mark('Practical')}</>}
              <Text style={[s.right, s.bold, { width: yearWidth }, !line.missing && !line.passed ? { color: RED } : {}]}>{!line.missing && <>{!line.passed && '*'}{line.total}<Text style={{ fontSize: 7, fontWeight: 400 }}>/{line.full}</Text></>}</Text>
              {last && <Text style={[s.right, s.bold, { width: lastWidth }]}>{line.missing ? '' : rules.show_grades ? gradeFor(subjectPercent(line), rules.grades) : hasLetter(line) ? 'L' : ''}</Text>}
            </View>
          )
        })}
        {rules.show_total && (
          <View style={[s.line, s.bold, { paddingVertical: padding, backgroundColor: colors.tint, alignItems: 'center' }]} wrap={false}>
            <Text style={{ flex: 1, paddingHorizontal: 5 }}>Total</Text>
            {exams.map(({ id }) => <Text key={id} style={[s.right, { width: width * types.length, fontSize: markSize }]}>{student.totals[id]?.maximum ? `${student.totals[id].total}/${student.totals[id].maximum}` : '–'}</Text>)}
            <Text style={[s.right, { width: (split ? 3 : 1) * yearWidth }]}>{complete && `${student.total}/${student.full}`}</Text>
            {last && <Text style={[s.right, { width: lastWidth }]}>{complete && rules.show_grades && gradeFor(student.score, rules.grades)}</Text>}
          </View>
        )}
      </View>
      {notes && <Text style={[s.small, { marginTop: 3 }]}>{notes}</Text>}

      <View style={[s.row, { marginTop: 10, gap: 28 }]} wrap={false}>
        <Bars exams={exams} student={student} color={colors.main} />
        <View style={{ flex: 1 }}>
          {areas.length > 0 && <>
            <Text style={s.bold}>Activities and conduct</Text>
            <View style={{ marginTop: 2, marginBottom: 6 }}>
              {areas.map((area) => <View key={area} style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 0.5, borderColor: RULE, paddingVertical: 2 }}><Text>{area}</Text><Text style={s.bold}>{rules.scale.includes(student.activities[area]) ? student.activities[area] : ''}</Text></View>)}
            </View>
          </>}
          {attendance !== null && <Text>Came to school on <Text style={s.bold}>{student.came} of {student.days} days</Text></Text>}
        </View>
      </View>

      <View wrap={false} style={{ marginTop: 10 }}>
        <Text style={s.bold}>Class teacher’s remarks</Text>
        {student.remark ? <Text style={{ marginTop: 2 }}>{student.remark}</Text> : <><View style={{ borderBottomWidth: 0.75, borderColor: RULE, height: 17 }} /><View style={{ borderBottomWidth: 0.75, borderColor: RULE, height: 17 }} /></>}
      </View>

      <View style={s.signs} wrap={false}>
        <View style={s.sign}><Text>Class teacher</Text></View>
        <View style={s.sign}><Text>Parent</Text></View>
        <View style={s.sign}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
          {signature ? <Image src={signature.picture} style={{ width: 120, height: 34, objectFit: 'contain' }} /> : <View style={{ height: 30 }} />}
          <Text style={{ textAlign: 'center' }}>{['Principal', signature?.name ?? school.principal_name].filter(Boolean).join(', ')}</Text>
        </View>
      </View>
      <View style={[s.small, { marginTop: 8, paddingTop: 4, borderTopWidth: 0.5, borderColor: RULE }]} wrap={false}>
        <Text>{passRule(rules, taken.flatMap(({ parts }) => parts))}</Text>
        {rules.show_grades && <Text>Grades: {rules.grades.map(({ grade, from }) => `${grade} from ${from}%`).join(', ')}.</Text>}
        {areas.length > 0 && <Text>Activities: {rules.scale.join(', ')}, from the best down.</Text>}
        {published && <Text>Results published on {formatDate(published)}.</Text>}
      </View>
    </Page>
  )
}

/** One A4 page for each student. */
export function YearPdf({ results: { students, ...results }, ...rest }: Props & { results: Omit<YearResults, 'students'> & { students: CardStudent[] } }) {
  return (
    <Document title={`Year report cards ${rest.year}, ${rest.section}`} author={rest.school.school_name}>
      {students.map((student) => <Card key={student.id} student={student} {...results} {...rest} />)}
    </Document>
  )
}
