import 'server-only'
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Exam } from '@/app/exams/data'
import { formatDate } from '@/lib/dates'
import { gradeFor, outcome, paperName, passes, percent, showMark, type ExamPaper, type ResultRow } from '@/lib/exams'
import { COBALT, INK, RED, RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 10.5, color: INK, paddingVertical: 36, paddingHorizontal: 44 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  bold: { fontWeight: 700 },
  title: { marginTop: 14, marginBottom: 12, paddingVertical: 6, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: COBALT, flexDirection: 'row', justifyContent: 'space-between', gap: 16, alignItems: 'baseline' },
  line: { flexDirection: 'row', borderBottomWidth: 0.75, borderColor: RULE, paddingVertical: 4 },
  subject: { flex: 1, paddingRight: 10 },
  cell: { width: 72, textAlign: 'right' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14, rowGap: 8 },
  fact: { width: '25%', paddingRight: 10 },
  blank: { borderBottomWidth: 0.75, borderColor: RULE, height: 20 },
  signs: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 40 },
})

function Fact({ label, value }: { label: string; value: string }) {
  return <View style={s.fact}><Text>{label}</Text><Text style={{ fontSize: 13, fontWeight: 700 }}>{value}</Text></View>
}

function Card({ exam, section, papers, student, school, logo }: { exam: Exam; section: string; papers: ExamPaper[]; student: ResultRow; school: SiteInfo; logo: PdfImage | null }) {
  const score = student.missing ? null : percent(student.total, student.maximum)
  return (
    <Page size="A4" style={s.page}>
      <View style={s.row}>
        <SchoolHead school={school} logo={logo} />
        {school.affiliation && <Text style={{ maxWidth: 170, textAlign: 'right' }}>{school.affiliation}</Text>}
      </View>
      <View style={s.title}>
        <Text style={{ fontSize: 15, fontWeight: 700, flexShrink: 1 }}>Report card: {exam.name}</Text>
        <Text style={{ flexShrink: 0 }}>{exam.term}, {exam.academic_years.name}</Text>
      </View>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: 700 }}>{student.full_name}</Text>
          {student.guardian_name && <Text>Child of {student.guardian_name}</Text>}
          {student.dob && <Text>Born {formatDate(student.dob)}</Text>}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[s.bold, { fontSize: 14 }]}>{section}</Text>
          {student.roll_no && <Text>Roll no. {student.roll_no}</Text>}
          <Text>Admission no. {student.admission_no}</Text>
        </View>
      </View>
      <View style={{ marginTop: 14 }}>
        <View style={[s.line, s.bold, { borderBottomWidth: 1.5 }]} fixed>
          <Text style={s.subject}>Subject</Text><Text style={s.cell}>Maximum</Text><Text style={s.cell}>Marks</Text><Text style={s.cell}>Grade</Text>
        </View>
        {papers.map((paper) => {
          const mark = student.marks[paper.subject_id]
          const failed = mark && !passes(mark, paper.max_marks, exam.pass_percent)
          return (
            <View key={paper.subject_id} style={s.line} wrap={false}>
              <Text style={s.subject}>{paperName(paper)}</Text>
              <Text style={s.cell}>{mark?.status === 'Exempt' ? '' : paper.max_marks}</Text>
              <Text style={[s.cell, failed ? { color: RED, fontWeight: 700 } : {}]}>{showMark(mark) || 'Not entered'}</Text>
              <Text style={s.cell}>{mark?.status === 'Marked' ? gradeFor(percent(mark.marks!, paper.max_marks), exam.grades) : ''}</Text>
            </View>
          )
        })}
        <View style={[s.line, s.bold, { fontSize: 12, borderBottomWidth: 1.5 }]} wrap={false}>
          <Text style={s.subject}>Total</Text><Text style={s.cell}>{student.maximum}</Text><Text style={s.cell}>{student.total}</Text><Text style={s.cell}>{gradeFor(score, exam.grades)}</Text>
        </View>
      </View>
      <View style={s.facts} wrap={false}>
        <Fact label="Result" value={outcome(student)} />
        {score !== null && <Fact label="Percentage" value={`${score}%`} />}
        {exam.show_rank && student.rank !== null && <Fact label="Rank in class" value={`${student.rank} of ${student.class_size}`} />}
        {student.days > 0 && <Fact label="Attendance" value={`${student.came} of ${student.days} days`} />}
      </View>
      <View wrap={false} style={{ marginTop: 18 }}>
        <Text style={s.bold}>Class teacher’s remarks</Text>
        {student.remark ? <Text style={{ marginTop: 4 }}>{student.remark}</Text> : <><View style={s.blank} /><View style={s.blank} /></>}
        <Text style={{ marginTop: 14, fontSize: 9 }}>
          Grades: {exam.grades.map(({ grade, from }) => `${grade} from ${from}%`).join(', ')}
        </Text>
        <Text style={{ fontSize: 9 }}>Pass mark: {exam.pass_percent}% in each subject</Text>
      </View>
      <View style={s.signs} wrap={false}>
        <Text>Class teacher</Text><Text>Parent</Text>
        <Text>Principal{school.principal_name && `, ${school.principal_name}`}</Text>
      </View>
      <Text style={{ marginTop: 10, fontSize: 9 }}>Results published on {formatDate(exam.published_at!)}</Text>
    </Page>
  )
}

/** One A4 page for each student. */
export function ReportsPdf({ students, ...rest }: { exam: Exam; section: string; papers: ExamPaper[]; students: ResultRow[]; school: SiteInfo; logo: PdfImage | null }) {
  return (
    <Document title={`Report cards, ${rest.exam.name}, ${rest.section}`} author={rest.school.school_name}>
      {students.map((student) => <Card key={student.id} student={student} {...rest} />)}
    </Document>
  )
}
