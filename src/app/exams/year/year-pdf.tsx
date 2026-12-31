import 'server-only'
import { Document, Text, View } from '@react-pdf/renderer'
import { Fact, ReportPage, s } from '@/app/exams/report-page'
import { gradeFor, paperName } from '@/lib/exams'
import { RED, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'
import { showYearMark, yearOutcome, type YearResults, type YearRow, type YearSettings } from '@/lib/year-report'

type Props = { year: string; settings: YearSettings; section: string; school: SiteInfo; logo: PdfImage | null }

function Card({ year, settings, section, school, logo, exams, subjects, student }: Props & Omit<YearResults, 'students'> & { student: YearRow }) {
  // Up to six exams share the width beside the subject.
  const cell = { width: Math.min(76, 300 / exams.length), textAlign: 'right' as const, fontSize: exams.length > 4 ? 9 : 10.5, paddingLeft: 4 }
  const last = { width: 48, textAlign: 'right' as const, paddingLeft: 4 }
  const complete = !student.missing
  return (
    <ReportPage title="Report card for the year" when={year} section={section} student={student} grades={settings.grades} passNote={`Pass mark: ${settings.pass_percent}% in the year result of each subject`} published={settings.published_at!} school={school} logo={logo}>
      <View style={{ marginTop: 14 }}>
        <View style={[s.line, s.bold, { borderBottomWidth: 1.5, alignItems: 'flex-end' }]} fixed>
          <Text style={s.subject}>Subject</Text>
          {exams.map((exam) => <View key={exam.id} style={[cell, { fontSize: 8.5 }]}><Text>{exam.name}</Text><Text style={{ fontWeight: 400 }}>{exam.term}</Text><Text style={{ fontWeight: 400 }}>{exam.weight}%</Text></View>)}
          <Text style={last}>Year %</Text><Text style={last}>Grade</Text>
        </View>
        {subjects.filter(({ subject_id }) => student.subjects[subject_id]).map((subject) => {
          const { result, exams: marks } = student.subjects[subject.subject_id]
          const lacking = Object.values(marks).some(({ status }) => status === null)
          return (
            <View key={subject.subject_id} style={s.line} wrap={false}>
              <Text style={s.subject}>{paperName(subject)}</Text>
              {exams.map(({ id }) => <Text key={id} style={cell}>{showYearMark(marks[id])}</Text>)}
              <Text style={[last, s.bold, !lacking && result !== null && result < settings.pass_percent ? { color: RED } : {}]}>{lacking ? '' : result ?? 'Exempt'}</Text>
              <Text style={last}>{lacking ? '' : gradeFor(result, settings.grades)}</Text>
            </View>
          )
        })}
        <View style={[s.line, s.bold, { borderBottomWidth: 1.5 }]} wrap={false}>
          <Text style={s.subject}>Total</Text>
          {exams.map(({ id }) => <Text key={id} style={cell}>{student.totals[id]?.maximum ? `${student.totals[id].total}/${student.totals[id].maximum}` : '–'}</Text>)}
          <Text style={last}>{complete && student.score}</Text><Text style={last}>{complete && gradeFor(student.score, settings.grades)}</Text>
        </View>
      </View>
      <View style={s.facts} wrap={false}>
        <Fact label="Result for the year" value={yearOutcome(student)} />
        {complete && student.score !== null && <Fact label="Percentage" value={`${student.score}%`} />}
        {settings.show_rank && student.rank !== null && <Fact label="Rank in class" value={`${student.rank} of ${student.class_size}`} />}
        {student.days > 0 && <Fact label="Attendance" value={`${student.came} of ${student.days} days`} />}
      </View>
    </ReportPage>
  )
}

/** One A4 page for each student. */
export function YearPdf({ results: { students, ...results }, ...rest }: Props & { results: YearResults }) {
  return (
    <Document title={`Year report cards ${rest.year}, ${rest.section}`} author={rest.school.school_name}>
      {students.map((student) => <Card key={student.id} student={student} {...results} {...rest} />)}
    </Document>
  )
}
