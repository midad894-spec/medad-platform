from pathlib import Path
path = Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
text = path.read_text()
text = text.replace('setForm({ name: data.name ?? "", age: data.age ?? "", nationality: data.nationality ?? "", country: data.country ?? "", notes: data.notes ?? "" });', 'setForm({ name: data.name ?? "", certificateName: data.certificateName ?? data.name ?? "", age: data.age ?? "", nationality: data.nationality ?? "", country: data.country ?? "", notes: data.notes ?? "" });')
text = text.replace('[["name","الاسم"],["age","العمر"],["nationality","الجنسية"],["country","الدولة"]]', '[["name","الاسم"],["certificateName","كما تحب أن يظهر في الشهادة"],["age","العمر"],["nationality","الجنسية"],["country","الدولة"]]')
text = text.replace('update.mutate({ ...form, age: form.age ? Number(form.age) : null })', 'update.mutate({ ...form, age: form.age ? Number(form.age) : null })')
text = text.replace('<span className="text-xs text-[#81938b]">العمر</span>', '<span className="text-xs text-[#81938b]">الاسم في الشهادة</span><b className="mt-1 block">{data.certificateName ?? data.name ?? "—"}</b></div><div><span className="text-xs text-[#81938b]">العمر</span>', 1)
path.write_text(text)
