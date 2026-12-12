from pathlib import Path
p = Path('/home/ubuntu/medad-platform/client/src/pages/AdminExams.tsx')
s = p.read_text()
old = 'const saveQuestion = () => { const payload = { examId: Number(question.examId), prompt: question.prompt.trim(), optionA: question.optionA.trim(), optionB: question.optionB.trim(), optionC: question.optionC.trim() || undefined, optionD: question.optionD.trim() || undefined, correctOption: question.correctOption, points: Math.max(1, Number(question.points) || 1) }; if (editingQuestionId) updateQuestion.mutate({ id: editingQuestionId, ...payload }); else addQuestion.mutate(payload); };'
new = 'const saveQuestion = () => { if (!question.examId || !question.prompt.trim() || !question.optionA.trim() || !question.optionB.trim() || !question.optionC.trim() || !question.optionD.trim()) return toast.error("أكمل نص السؤال والخيارات الأربعة أولًا."); const payload = { examId: Number(question.examId), prompt: question.prompt.trim(), optionA: question.optionA.trim(), optionB: question.optionB.trim(), optionC: question.optionC.trim(), optionD: question.optionD.trim(), correctOption: question.correctOption, points: Math.max(1, Number(question.points) || 1) }; if (editingQuestionId) updateQuestion.mutate({ id: editingQuestionId, ...payload }); else addQuestion.mutate(payload); };'
if old not in s:
    raise SystemExit('saveQuestion target not found')
s = s.replace(old, new, 1)
old2 = '!question.optionA.trim() || !question.optionB.trim() || addQuestion.isPending'
new2 = '!question.optionA.trim() || !question.optionB.trim() || !question.optionC.trim() || !question.optionD.trim() || addQuestion.isPending'
if old2 not in s:
    raise SystemExit('button target not found')
s = s.replace(old2, new2, 1)
p.write_text(s)
print('updated')
