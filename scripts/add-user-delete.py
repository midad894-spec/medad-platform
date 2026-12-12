from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/AdminStudents.tsx')
s=p.read_text()
s=s.replace('import { Award, FileUp, MailPlus, Save, UserPlus } from "lucide-react";', 'import { Award, FileUp, MailPlus, Save, Trash2, UserPlus } from "lucide-react";')
needle='const update = trpc.admin.updateStudentProfile.useMutation({ onSuccess: () => { toast.success("تم تحديث بيانات الطالب"); utils.admin.students.invalidate(); }, onError: error => toast.error(error.message) });'
insert=needle+' const removeUser = trpc.admin.deleteUser.useMutation({ onSuccess: () => { toast.success("تم حذف المستخدم وبياناته التابعة"); setSelected(null); utils.admin.students.invalidate(); }, onError: error => toast.error(error.message) });'
if needle not in s: raise SystemExit('mutation marker missing')
s=s.replace(needle,insert,1)
needle2='{selected && <button onClick={() => { setSelected(null); setForm({ email: "", name: "", certificateName: "", age: "", nationality: "", country: "", gender: "" }); }} className="text-xs text-[#71837a]">تسجيل طالب جديد</button>}'
replace2='''{selected && <div className="flex flex-wrap items-center justify-between gap-3"><button onClick={() => { setSelected(null); setForm({ email: "", name: "", certificateName: "", age: "", nationality: "", country: "", gender: "" }); }} className="text-xs text-[#71837a]">تسجيل طالب جديد</button><button type="button" onClick={() => { if (window.confirm("سيتم حذف حساب الطالب وكل تسجيلاته ودرجاته ورسائله. هل تريد المتابعة؟")) removeUser.mutate({ id: selected.id }); }} disabled={removeUser.isPending || selected.role === "admin"} className="inline-flex items-center gap-1 rounded-lg bg-[#f7e9e6] px-3 py-2 text-xs font-bold text-[#a14c40] disabled:opacity-40"><Trash2 size={14}/>حذف المستخدم</button></div>}'''
if needle2 not in s: raise SystemExit('button marker missing')
s=s.replace(needle2,replace2,1)
p.write_text(s)
print('updated')
