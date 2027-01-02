# School ERP

A school portal that runs on a Windows PC in the school, works without internet, and can be opened to the internet from
the admin screen. The full specification is in [school-erp-windows-cloudflare-prd.md](school-erp-windows-cloudflare-prd.md).
Built so far: phase 1 (server stack, database, sign-in, internet gateway), phase 2 (public website and admissions), and
staff accounts, class setup, student records, attendance, the timetable, homework, practice quizzes, teachers' remarks, staff leave, substitute teachers, staff records and payroll, parent-teacher meetings, exams, and parent and student accounts from phase 3, and phase 4 (fees with printed
receipts, expenses, ID cards and certificates), with a dashboard for every role and reports for meetings.
From phase 5: daily backups with a locked copy in the cloud, online fee payment, and WhatsApp messages about absence and overdue fees.

## Set up on Windows

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) with the WSL 2 option. In its settings, turn on
   **Start Docker Desktop when you sign in** so the server comes back after a restart.
2. Copy this folder to the PC and double-click `start-school-server.bat`. The first run needs internet.
3. The browser opens a page to create the super admin account. Do this straight away: until it is done, anyone on the
   school network could.
4. Work through **Set up your school**. The list says what the portal still needs, from the school's address to the first backup, and floats
   over every screen of the super admin until all steps are complete and **Finish setup** is pressed. Steps a school does not need, such as
   the timetable, can be marked **Not needed**. Afterwards the list is at the end of the **Dashboard**.
5. Copy the `.env` file somewhere safe. This PC's database and the saved tunnel token cannot be opened without it. A backup can.

If other devices cannot open `http://<PC address>:3000`, allow Docker Desktop through Windows Firewall for private networks.

After changing the code, run `start-school-server.bat` again. It rebuilds the portal and applies new database migrations.

`docker compose down` stops the server and keeps the data. **`docker compose down -v` deletes the whole database.**

## Internet gateway

- **Off** is the default. No tunnel is started until the super admin turns access on.
- Turning access off blocks internet visitors at once with a "Local-Only Mode" page. The tunnel itself stays connected
  until the next restart, so visitors see that page and the temporary address survives being turned back on.
- If the portal cannot check the switch, internet visitors are refused.
- The database admin screen, the database and the Supabase gateway listen on the server PC only.
- Live updates over websockets work on the school network only, because the switch cannot
  close a websocket that is already open.

### Using your own domain

1. In the Cloudflare dashboard, create a tunnel and copy its token.
2. Add a public hostname to the tunnel, such as `portal.yourschool.edu.in`, with the service `http://nextjs:3000`.
3. In the portal choose **Your school's own domain**, enter the domain and token, and click **Save & switch mode**.

## Backups

- Every day at 3 pm the server saves the database and all uploaded files as one file in the `backups` folder. If the PC was off
  then, it does so as soon as it is on again. The last 7 days, 5 weeks and 12 months are kept.
- **Backups** in the portal shows the last one, makes one on request and downloads them. The super admin sees a yellow bar on
  every screen when there has been no backup for 2 days.
- **Download one to a pen drive every week and keep it outside the school.** The `backups` folder is on the same PC as the
  portal. The file has no password, so keep it as safe as the paper records.
- To save backups to another disk that is always connected, add `BACKUP_DIR=F:/school-backups` to `.env` and run
  `start-school-server.bat`.

To put a backup back, double-click `restore-backup.bat` on the server PC. It asks which one, first saves the portal as it is
now, and leaves internet access off. On a new PC, run `start-school-server.bat` first and copy the file into the `backups`
folder. The old `.env` is not needed for this. Only a saved Cloudflare tunnel token, the Razorpay keys, the WhatsApp access and the access to
Cloudflare R2 with its recovery key have to be entered again.
If parents pay online, compare the payments after the backup with the Razorpay dashboard: the restored portal does not know them.

### Copies in the cloud

The portal can send every backup to the school's own [Cloudflare R2](https://developers.cloudflare.com/r2/) bucket. This works
whether or not internet access to the portal is on, as long as the server PC has an internet connection.

1. In the Cloudflare dashboard, turn on R2 and create a bucket that is not public. R2 stores 10 GB a month at no charge; see its
   prices for more. Under **Manage** next to **API Tokens**, create a token with **Object Read & Write** for this bucket only.
2. In the portal, open **School**, **Backups** and save the account ID, the bucket's name and the two keys.
3. **Show the recovery key**, write it on paper and keep it outside the school. Then turn on **Save a copy in the cloud**.

- Backups are locked on the server PC (AES-256-GCM) before they are sent. Cloudflare cannot open them, and neither can anyone else
  without the recovery key. **If this PC and the paper are both lost, nobody can open them.**
- The newest backup goes up within a minute after it is made. If that fails, it is tried again every half hour, and after 3 days
  the super admin sees a yellow bar. The same 7 days, 5 weeks and 12 months are kept as on the PC.
- Someone who takes over the server PC could delete the copies too. To prevent this, add a lock rule of 30 days in the bucket's
  settings in Cloudflare. The portal then removes old copies when the lock ends.
- On a new PC, run `start-school-server.bat`, save the access and the recovery key under **School**, **Backups**, download the backup there,
  copy it into the `backups` folder and run `restore-backup.bat`. Turn on the copies only after that.

## Staff accounts

- The super admin adds teachers, accountants, HR and other super admins under **Staff**, **Sign-in accounts**. The portal sends no email: it shows a
  temporary password once, to hand over in person, and asks for a new one at the first sign-in.
- **Reset password** makes a new temporary password and signs the person out everywhere.
- **Turn off account** closes the portal to someone who has left and keeps their past work.
- Everyone can change their own password by clicking their name at the top.

## Dashboards

Everyone lands on their own dashboard after signing in. Figures lead to the screen they come from, and every chart can be read as a table.

- **Super admin:** what waits for a decision, attendance today, fees and expenses, charts of money, attendance, unpaid fees, students and the
  latest published exam, who is on leave, and the holidays, exams and meetings of the next 14 days.
- **Accountant:** fees and expenses of the day and the month, unpaid fees, and what waits at the office.
- **Teacher:** today's lessons, homework, leave, and the attendance of their own sections. No money is shown.
- **HR:** staff, leave, the state of the payroll, salaries by month, and what is still missing. No students, fees or marks.
- **Parent and student:** attendance, results by subject and homework of the child. Only parents see fees.

## Reports

- The super admin and the accountant open **Reports**, choose the days, tick the reports and save them as one PDF or Excel file for a meeting.
- Money, unpaid fees, students, attendance and exam results are ticked at first. They have totals only and name no student, so the file
  can be shared with the board.
- **Students who owe fees** lists names and phone numbers. It is for the office, is marked so, and is left out unless it is ticked.
- Unpaid fees and student numbers are as of today, whatever period is chosen. Only published exams are counted.
- Money counts only what is in the portal, as under **Fees against expenses**.

## Classes

- **Classes** holds the school year, classes, sections, class teachers and subjects. Class 1 to 12 are there from the start;
  add Nursery or KG and choose their place in the list.
- Type several sections at once, such as `A, B, C`, and copy a subject list from one class to the next.
- A teacher sees the students of a section when they are its class teacher or teach one of the class's subjects.
- Something already in use, such as a section with students, cannot be deleted.

### Holidays

- The super admin enters the school's holidays under **School**, **Holidays**, each with its first and last day. Sundays need no entry.
- On a holiday the portal does not ask for attendance, there are no lessons to cover, and days of leave do not count. Tick **Only the
  students are off, the staff work** when leave should still count.
- Staff find the list under **Attendance**, **Holidays**. Parents and students see the coming holidays on their first page and in the attendance calendar.
- **Calendar … as PDF** on the same page saves the school year as an A4 poster with the school's logo, colours and contact details, to print or share.
  Staff, parents and students can all save it. The logo, address and phone number come from **School**, **Website**, **Edit school details**.
- A section can still be marked on a holiday, for a school that opens after all.

### The next school year

- Add the next year under **School**, **Classes**, **School years**, and plan it under **Next school year**. Only the super admin can do this.
  Nothing happens to the classes until the year is started, so the plan can be made over several weeks.
- Usually a section goes one class up into the section of the same name, and the last class leaves the school. The super admin can
  choose something else for a section, or for single students who stay, leave or change section.
- **Check first** lists what is better finished before: exams and year report cards that are not published, regular bills that were
  not made, and students added in the last 60 days, who may have been admitted for the new year and must not go up.
- **Move everyone and start** moves all students, gives out roll numbers and changes the school year in one step. It needs a backup
  from the last day. Those who leave get the status **Passed out** and keep their records.
- The move can be undone for 14 days, as long as no attendance is marked, no regular bills are made and no exam is added in the new year.
- Old marks, report cards and registers stay with the class and section where they were made. Class teachers, subjects and the
  timetable stay as they are. Copy the fees under **Fee amounts**, and choose the students for optional fees again.

## Students

- The super admin and accountants add and edit students under **Students**, **All students**. Only the super admin can delete a record, and only
  while it has no attendance, marks, fees or certificates.
- **Import from Excel** reads a CSV file, shows what it understood and adds everyone or nobody. Students whose admission
  number is already in the portal are left as they are, so a longer version of the same list can be imported later.
- Set an application to **Approved** and choose **Add as a student** to carry its details and photo over.

### Quick search

- **Search** at the top of every screen, or **Ctrl+K**, is for the super admin and the accountant. It finds students, parents, staff, receipts,
  expenses, applications, certificates, online payments, classes, exams, coming holidays and the pages of the menu.
- Type part of a name, in any order, a phone number with or without spaces, an admission number, or the number of a receipt (`R00012`, `r12`
  or `12`), an expense (`E00012`) or a staff record (`ST001`). UPI and cheque references work too. What a student owes is shown next to the name.
- Enter opens the first result, and the arrow keys go through the others.
- It reads as the person who is signed in. The accountant sees teachers with their timetable, but no staff records.

### Long lists

- Long lists are shown a page at a time, with the number of rows below. A search or filter stays on while the pages are turned.
- Printing the collection or the expenses prints every row of the list, not only the page on the screen.
- Class registers, marks and the payroll of a month stay on one page, so that nothing that was ticked or typed is missed.

### Excel

- **Save as Excel** downloads the list on the screen, with the same class, days and search: students, fees owed, collection, expenses and
  the month register. The lists of money have a total that follows the filter in Excel.
- The student list has the headings of **Import from Excel**.
- These files hold names, phone numbers and addresses. Delete them from shared computers when they are no longer needed.

## Attendance

- Teachers sign in on a phone and land on **Attendance**. Everyone starts as present, so they tap only who is absent, late or
  on leave, then save. Class teachers and teachers of the class's subjects can mark a section.
- Teachers can correct the last 7 days. The super admin can correct any day, or clear a register taken by mistake.
- The office sees which sections are not marked yet and who is absent, with the parent's phone number.
- **Month register** shows a whole month for a section and prints on A4. A day nobody marked, such as a holiday, does not
  count. Late counts as attended and leave does not.

### WhatsApp messages

- When a student is marked absent, the parent gets a WhatsApp message through Meta's Cloud API. It goes out 10 minutes after the
  register is saved, so a mistake can be corrected first, and only on the same day between 7 am and 8 pm. Internet access must be on.
- The super admin sets it up under **Attendance**, **WhatsApp messages**: save the two IDs and the access token from Meta, send the
  wording to Meta for approval, which can take a day, send a test, and then turn it on.
- It goes to the phone number on the student's record, or else to that of a parent account. The office sees next to each absent
  student whether the message was sent, or why not, and should call those parents.
- Meta allows messages only to parents who agreed to them, so ask for this on the admission form. For a parent who says no, turn off
  **Send WhatsApp messages to the parent** on the student's record.
- Meta charges the school for each message. A new account can write to 250 different people in 24 hours; Meta raises this later.
- With the school's own domain, the portal can also show which messages were delivered and read.

### WhatsApp lists

- **WhatsApp lists** (for the super admin under **School**, for the accountant under **Students**) has a list for everyone, all students and parents,
  all staff, teaching staff, non-teaching staff, and each class. The lists follow the student and staff records by themselves.
- Students are reached at their parents' number. Each number is on a list once, also when a parent has several children there.
- The accountant uses the lists of students and parents and of the classes. Only the super admin writes to staff.
- **Send a notice** writes to a whole list through Meta's Cloud API. It needs the WhatsApp access above and Meta's approval of the wording for
  notices. Messages that have not gone out yet can be stopped. What is left over after 3 days is not sent.
- **Save contacts** needs no access from Meta. Open the file on the school's phone, then make a broadcast list or group in the WhatsApp app. The
  portal cannot make these in the app or keep them up to date there.
- To leave a person out, turn off the messages on the student's record or untick **Gets WhatsApp notices from the school** on the staff record.

## Timetable

- The super admin first sets the **School timings**, under the School menu. They are the same for every class. A gap between two periods is a break.
- There are two sets to begin with, Summer from 1 March and Winter from 1 November. Names, dates, school hours and periods can all be changed,
  and there can be up to 4 sets. The portal changes over by itself on each date, every year.
- Every set has the same number of periods, so the lessons are entered once. **Work out the periods for me** fills in the times from the first period.
- The timings in use appear on the timetables, on the record of staff whose **Hours of work** are left empty, and at the foot of the website.
- To make a class's timetable, choose a subject and tap its periods. Periods where the teacher or room is already busy with
  another class are striped and cannot be chosen, and the database refuses a clash as well.
- **Copy to the other days** repeats one day through the week, leaving out what would clash.
- When a teacher leaves, **Timetable** lists the lessons that need someone new. Choose the new teacher for the subject and
  hand over all its lessons in one step.
- Teachers see their own week, starting with today on a phone. Any timetable prints on one A4 page.
- A teacher in the timetable of a section can also mark its attendance.

## Homework

- Teachers set homework under **Homework** for a subject they teach, in one section or the whole class, with up to 5 photos or
  PDFs. Without a due date it is shared as notes.
- Everyone who teaches a section sees all its homework, so a class does not get too much for one day. Only the teacher who set
  it can change it. The super admin can also delete it.
- Homework moves to **Past** after its due date, and notes after 14 days. Parents see the homework of their
  child's class in the same two lists.

## Practice quizzes

- Teachers write multiple-choice questions under **Quizzes** for a subject they teach, in one section or the whole class, and
  mark the right answers. **Save without sharing** keeps a quiz from students until it is ready. **Copy** reuses it for another class.
- Students answer in their own account, up to 20 times each quiz. When they finish, the portal shows the score, the right
  answers and the explanations. The right answers are not sent to the phone before that.
- An open quiz can be answered without a connection. The answers are kept on the phone and sent when it reaches the school again
  with the portal open. Opening the page needs a connection.
- The teacher sees each student's first and best score, and how many got each question right at the first try. Parents see their
  child's scores and answers. Scores are practice and never count in report cards.
- Once a student has answered, questions can be corrected, and all scores follow, but not added or removed.

## Remarks

- Teachers write remarks about the students they teach under **Exams**, **Remarks**. Each remark is either for the school only or shared
  with the student and the parents, who find it on their overview. The school's own remarks never appear there.
- Everyone who teaches the student, and the super admin, can read all of them. A remark is not edited. Its writer or the super
  admin can delete it. The super admin finds the remarks on the student's record.

## Leave

- Teachers, accountants and HR ask for leave under **For you**, **Your leave**: the kind, the days or half a day, and the reason. Up to 30 days back is
  possible, for medical leave written down afterwards. They can withdraw a request until it is answered, and approved leave until
  the day before it starts.
- The super admin sees a notice on every screen while requests are waiting. **Staff**, **Leave** shows each request with the days
  already approved this school year and the lessons that would have no teacher, and lists who is away in the next 14 days. A
  decision can be changed later.
- Sundays and the school's holidays are not counted.
- **Leave without pay** takes a thirtieth of the month's salary off for each day, once it is approved. HR sees all leave and does not decide on it.

## Staff records and payroll

HR and the super admin work here. HR cannot change their own record, salary or payslip, and teachers and accountants cannot open these screens.

1. Under **Staff records**, add everyone the school pays, teaching and non-teaching, with or without a sign-in account. Enter the bank
   account, and under **Salary and payslips** the basic pay, dearness allowance, other allowances and what is held back each month.
2. Under **Payroll**, **PF and professional tax**, check the PF shares and the salary limit, and copy the professional tax slabs of your state. Until
   the slabs are filled in, no professional tax is held back. Ask the school's accountant to confirm both.
3. **Prepare salaries** works out a month. Open a person to enter unpaid days, extra pay or a deduction for this month only.
4. HR sends the month for approval. Only the super admin approves it, or sends it back with a message.
5. Pay the people with **List for the bank**, then tick them and choose **Mark as paid**. The portal itself sends no money.

- **Details** on a record holds the person, job, address, bank and emergency contact of everyone. Teaching staff also have the level and subjects
  they teach, their degrees, TET or CTET, training, and teaching experience, which the portal adds up from the earlier jobs.
- Every qualification is saved with its certificate or marksheet, and every earlier job with its experience letter or a certificate. Entries from
  before this rule say **Not attached**, and need a file the next time they are changed.
- **Documents** keeps everything else, such as the photo, PAN card, appointment letter, police verification and driving licence. One that runs out
  within 30 days is marked on the record.
- Staff files are JPG, PNG or PDF, up to 1 MB each. Photos are made smaller by themselves; a larger PDF has to be scanned again at a lower quality.
  Only HR and the super admin can open them.
- Of an Aadhaar number the portal keeps only the last 4 digits. Attach a masked copy, and not a full one.
- The Excel file of the staff records has sheets for education, earlier jobs and documents.
- A month always counts 30 days. Someone who joins or leaves in the month is paid a thirtieth for each calendar day at work.
- PF is worked out on basic and dearness allowance, for those whose record says so. ESI and income tax are not worked out; enter them as
  deductions if they apply.
- An advance is noted in the staff record and held back month by month until it is given back.
- Each payment makes one expense called Salaries, without names. Stop entering salaries by hand, or they count twice. Advances and the
  deposits of PF and professional tax are still entered under **Expenses**.
- The super admin can undo a payment with a reason. A paid month cannot be opened again before that.
- Staff read and save their own payslips under **For you**, **Your payslips**, once the month is approved.
- The register can be saved as PDF, to be signed, or as Excel.

## Substitutes

- **Staff**, **Substitutes** lists the lessons of every teacher on approved leave that day. The super admin chooses a free teacher
  for each, or presses **Suggest substitutes**, which prefers those who teach the class and have the fewest lessons, and then saves.
- A teacher who only called in the morning is added with **Mark as away**, which records one day of approved leave.
- A notice tells the super admin when a lesson later today has no teacher. For half a day of leave choose the lessons yourself,
  because the portal does not know which half it is.
- Substitutes see their lessons above every screen and under **Timetable**, and on that day they see the section like its other
  teachers, so they can mark its attendance. Families see who comes, but not why.
- When the leave is taken back, or the timetable changes so that a substitute no longer fits, the substitute is removed.

## Parent-teacher meetings

- The super admin adds a day under **Teaching**, **Parent-teacher meetings**, with the hours, the minutes for each parent and the classes.
  Every teacher of those classes then has times to book.
- Parents find it on their overview and book one time with each teacher of their child, until the day before. They can move or
  cancel it, and cannot be with two teachers at once. Teachers on approved leave that day cannot be booked.
- Teachers open their times from the line above every screen. **Fill** books a parent who called or keeps a time free, and the
  list can be printed. The super admin can do the same for every teacher.
- Once a time is booked, the day, hours and classes are fixed. The portal does not send messages, so tell the parents yourself when a
  time is cancelled.

## Exams and report cards

- The super admin adds an exam under **Exams**, which gives every subject of the chosen classes a paper. **Set papers and dates**
  changes the maximum marks, the day and the time of each. **Pass mark and grades** holds the exam's own grades, so changing
  them for a later exam leaves old report cards as they were.
- The office prints admit cards for a section, two to an A4 page, once the papers have dates.
- Teachers find their subjects on the first page of **Exams** and enter marks on a phone or a computer. **Absent** counts as zero
  and as not passed. **Exempt** is for a student who does not take the subject, and leaves it out of the total.
- Totals, percentages, grades and ranks are worked out by the portal. A student passes by reaching the pass mark in every subject.
  Only those who passed are ranked, among the whole class, and equal percentages share a rank.
- The class teacher or the super admin can write a remark for each report card, from the section's page in the exam. Without one,
  the card has lines to write on by hand.
- **Publish results** locks all marks and remarks, for the super admin too, and lets report cards be printed for a section or one student.
  **Open marks again** undoes it to correct a mistake.
- Each report card covers one exam, with the attendance of the school year up to the day it was published.
- **Year report cards**, beside each school year, combine exams into one A4 page per student. The super admin chooses which exams count
  and how much, together 100%, and publishes the year once those exams are published. An exam in which a student has no marks at all,
  such as before they joined, does not count for them.
- Classes up to VIII, IX and X, and XI and XII each have their own rules under **Exams and rules**: pass marks, grades, what is printed and the
  activities the class teacher grades. They start with what the boards of Manipur ask, so check them against the latest circular. The
  group of a class comes from its name and can be changed there.
- A subject and its practical or internal marks belong together if they have the same name, one as a theory and one as a practical subject.
  Each is passed separately, and then the subject as a whole. The year marks of each part are the weighted average of its
  percentages, out of the full marks of the exam that counts most, rounded to whole marks. Totals, grades, divisions and ranks come from those.
- In Classes XI and XII English, Manipuri and the best others make a total of five subjects. Further subjects are printed as extra and do no harm.
- The card says which class a student is promoted to if they passed, or where they went once the next school year has started. After Class X it says
  nothing, because the board decides.
- Before publishing, **See drafts of the cards** shows them marked as a draft. The principal's signature is the one under **Signatures** on
  the day of publishing.
- While a year is published, the exams in it cannot be opened again. **Open the year again** comes first.

## Fees

- The super admin sets what each class pays under **Fees**, **Fee amounts**: every month, every 3 months or once a year. A fee can
  be for chosen students only, such as the bus.
- Once a month, **Make bills** adds the bills for everyone. Doing it again adds only what is missing. A quarterly or yearly fee
  that began in an earlier month has to be ticked on purpose, so that nobody is billed for what they paid on paper.
- To take a payment, find the student, tick the bills and enter the amount received. A part payment goes to the oldest bill
  first. The receipt opens as a PDF with a copy for the parent and one for the school.
- Receipt numbers have no gaps. Nobody can edit or delete a receipt. The super admin can cancel one, which keeps it on record.
- Only the super admin gives discounts, removes bills and sets a student's own amount.
- **Collection** shows what was taken on any days, by cash, UPI, bank transfer and online, and by who took it.
- Enter dues from before the portal with **Add a charge** in the student's fee account.

### Reminders

- **Fees**, **Reminders** lists every student with overdue bills. The office ticks whom to remind and sends the parents a WhatsApp
  message with the amount and the date it is unpaid since. Nothing is sent without this.
- It uses the same WhatsApp access as the absence messages, but the wording needs its own approval from Meta: the super admin sends it
  under **Attendance**, **WhatsApp messages**. The absence messages need not be turned on.
- A parent gets at most one reminder per student in 7 days. If the bills are paid before the message goes out, it is not sent.
- Reminders go out between 7 am and 8 pm while internet access is on. One that could not go out within 3 days is given up.

### Online payment

- Parents tick bills on their **Fees** page and pay through [Razorpay](https://razorpay.com). The receipt is made by the portal, with the next
  number. It needs internet access to be on.
- The super admin sets it up under **Fees**, **Online payments**: save the test keys, make a test payment of ₹1, and when Razorpay
  has approved the account, save the live keys and turn on **Parents can pay online**. Parents never see test payments.
- The portal asks Razorpay itself whether an order is paid, so a payment is found even when the parent's phone lost its connection.
  It asks every minute at first and then less often. With the school's own domain, Razorpay can also notify the portal at once.
- When bills were paid at the counter while an online payment was on its way, the money that is left over is listed under **To give back**.
  So is a payment whose receipt was cancelled. The super admin gives it back from there. Do it there and not in the Razorpay
  dashboard, so that the portal knows.
- Razorpay receives the amount, the school's name and the parent's mobile number, but nothing about the student. Its charges are
  taken from what it pays out to the school, so the amount in the bank is lower than the receipts.

### Expenses

- **Fees**, **Expenses** keeps what the school spends: the amount, the day, who was paid, what for, how, and up to 5 photos or PDFs of the bill.
  The school can add its own kinds of expense next to the usual ones.
- The accountant and the super admin add expenses. The accountant can correct an own entry on the day it was made. After that only the super
  admin can.
- Expense numbers have no gaps and nothing is deleted. The super admin can remove an expense with a reason. It then no longer counts but stays on record.
- **Fees against expenses** shows both for each month of a school year, or of the last 12 months. It counts only what is in the portal, so other income, such as
  a donation, is missing. Enter Razorpay's charges as an expense.

## ID cards and certificates

- **Students**, **ID cards** prints a section, ten cards to an A4 page at bank card size. Tick only the students who need one.
  The QR code holds the admission number.
- To make a transfer, provisional, character, bonafide or event certificate for one student, open the student's record. The portal fills in
  what it knows, and anything left empty on a transfer certificate prints as a blank line.
- **Certificates**, **Certificates for an event** makes them for many students at once, from any class, each with an award such as first place
  or taking part. They print together.
- Under **School**, **Certificate designs**, the super admin sets for each kind the style, paper, colours, title, wording, signatures, logo and
  photo, or a background picture of the school's own. The student's name is printed in one of five cursive typefaces or like the other text.
  The logo can stand next to or above the school's name, at either edge or between the signatures, and its size is set there too. **Test print** shows the PDF before saving. The lines of a transfer certificate are fixed.
- **Certificates**, **Signatures** prints pictures of signatures above the names. The super admin adds one for each person who signs, from a
  photo on white paper. The super admin and the accountant switch them on or off for each kind. A certificate keeps the signatures of the day
  it was made, and **Print without signatures** leaves them out. The pictures are in a closed store that only the office can read.
- A transfer certificate marks the student as having left. It warns about unpaid fees but does not stop.
- Each kind has its own numbers, starting again every year, such as TC/2027/001. A certificate keeps the details and the
  design it was given with. Only the super admin can cancel one, which keeps it on record and puts a transferred student back.
- Add the school's logo and affiliation number under **School**, **School details**.
- All PDFs, receipts included, use Latin typefaces. Names in other scripts do not print correctly on them.

### Merit students

- Publishing the year report cards keeps each student's rank. The first 3, 4 or 5 ranks of a class are its merit students. The super admin
  sets how many on **Students**, **Merit students**, for each year, and the next year starts with the same number. Equal marks share a rank.
- **Merit students** lists them by class and makes their certificates.
- The student's record shows the merit year and the rank in every published year. Families see them too. If the year report hides ranks,
  families see only that the child is a merit student.
- Opening a published year report again takes its ranks away until it is published once more. Certificates already given stay.

## Parent accounts

- The office opens a student and uses **Add a parent**. The parent signs in with their mobile number and a temporary password,
  which is shown once and replaced at the first sign-in. No email is needed.
- For brothers and sisters, add the same mobile number to each student. The parent keeps one account and switches between them.
- For a whole section, use **Students > Sign-in accounts**. It makes an account from the name and phone number on each record
  and prints a slip for every parent. The passwords are shown once, so print before leaving the page; **New slips** replaces
  lost ones for parents who have not signed in yet. Students without a number, or whose number is given under two names, are
  listed to correct first.
- **New password** replaces a forgotten one. **Remove** closes that student to the parent at once, and deletes the account when
  no other student is left on it. For a new mobile number, remove the parent and add them again.
- Parents see homework, attendance, the timetable, unpaid fees with receipts, and results with the report card once they are
  published. They can pay fees online if the school allows it, and change nothing else. Away from the school's network they need the internet gateway to be on.

## Student accounts

- **Students > Sign-in accounts**, **Students** makes an account for everyone in a section, with slips as for parents. For one
  student, use **Let the student sign in** on their record. Choose the classes that are old enough.
- Students sign in with their admission number. Capitals make no difference. If the number is corrected on the record, they
  sign in with the new one.
- They see homework, attendance, the timetable, published results and their ID card, but no fees, and answer practice
  quizzes. They change nothing else.

## Website and admissions

- The home page is public. Staff, parents and students use **Sign in** at the top right.
- **Website** in the admin screens holds notices, events, photo albums, the home page photo and the school's details.
  Turn off **Show on the website** to keep something as a draft.
- Photos are scaled down in the browser before they are sent, which also removes their GPS position.
- Applications from the website arrive under **Students**, **Admissions**, where the super admin and accountants can open the documents,
  set a status and keep a private note. Only the super admin can delete one.
- From the internet, one connection can send 5 applications an hour and the school accepts 300 a day. The school network
  has no limit, so the office can enter walk-in applications on the same form.
- To stop taking applications, open **Edit school details** and turn off **Accept admission applications online**.

## Colours

- Under **School**, **Colours**, the super admin chooses one of eight colour schemes for the website and the portal, or one to five own
  colours: main colour, menu bar, page, text and highlight. The portal works out those that are left automatic.
- A colour that would make text hard to read is shown a little darker or lighter. The page says so, and a preview shows light and dark.
- The moon or sun at the top of every page switches between light and dark on that device. Before that, the portal follows the device.
- Paper is always light. Receipts, certificates, report cards and ID cards in PDF keep their own colours.

## Demo data

- Under **School**, **Demo data**, the super admin adds invented records for trying out every screen: 40 students in classes named Demo Class,
  staff, parents, attendance, timetable, homework, exams, fees, expenses, admissions, certificates and website entries.
- The page lists the demo accounts. They share one password, which is shown once. **Set a new password** makes another.
- Nothing leaves the school: demo students get no WhatsApp messages and cannot pay online. Demo notices and events do show on the public website.
- Demo staff records and two months of payroll are added only while the school has no staff records or payroll of its own.
- **Remove demo data** takes out the demo records and everything entered for them or by demo people. The school's own records stay.
  Students added by hand to a demo class are removed only after the super admin ticks that they were tests.
- Remove the demo data before entering real fees, certificates or expenses. Both share one run of numbers, so a gap would stay otherwise.
- A demo account that made a real receipt or certificate is switched off and not deleted, so that the record keeps its name.

## How it fits together

| Service | Job |
| --- | --- |
| `nextjs` | The portal on port 3000. `src/middleware.ts` applies the internet switch and checks roles. |
| `/supabase/*` | Sent on to `supabase-kong` by `next.config.ts`, so one address covers Auth and Storage. |
| `tunnel-controller` | Runs `cloudflared` to match `system_settings`, and writes back the address and status. |
| `migrate` | Applies new files in `supabase/migrations` at each start. |

## Checks

```sh
npm install
npm test && npm run typecheck && npm run lint
# Row-level security, as every role, against the running database. Changes nothing.
docker compose exec -T supabase-db psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/rls.sql
```
