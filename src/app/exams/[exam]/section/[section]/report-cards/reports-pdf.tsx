import 'server-only'
import { Document, Text, View } from '@react-pdf/renderer'
import type { Exam } from '@/app/exams/data'
import { Fact, ReportPage, s } from '@/app/exams/report-page'
import { gradeFor, outcome, paperName, passes, percent, showMark, type ExamPaper, type ResultRow } from '@/lib/exams'
import { RED, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'

function Card({ exam, section, papers, student, school, logo }: { exam: Exam; section: string; papers: ExamPaper[]; student: ResultRow; school: SiteInfo; logo: PdfImage | null }) {
  const score = student.missing ? null : percent(student.total, student.maximum)
  return (
    <ReportPage title={`Report card: ${exam.name}`} when={`${exam.term}, ${exam.academic_years.name}`} section={section} student={student} grades={exam.grades} passNote={`Pass mark: ${exam.pass_percent}% in each subject`} published={exam.published_at!} school={school} logo={logo}>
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
    </ReportPage>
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
