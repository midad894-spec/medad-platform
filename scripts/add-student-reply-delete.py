from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
s=s.replace('Download, Headphones, LogIn, Play, Send, UserRound', 'Download, Headphones, LogIn, Play, Send, Trash2, UserRound', 1)
s=s.replace('const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) }); const repliedMessages', 'const utils = trpc.useUtils(); const { data: messages } = trpc.student.messages.useQuery(undefined, { enabled: Boolean(user) }); const hideReply = trpc.student.hideMessageReply.useMutation({ onSuccess: () => { void utils.student.messages.invalidate(); toast.success("تم حذف الرد من حسابك فقط"); }, onError: error => toast.error(error.message) }); const repliedMessages', 1)
s=s.replace('<span className="mt-2 block text-[11px] text-[#71837a]">ردت الإدارة على رسالتك</span>', '<div className="mt-2 flex items-center justify-between gap-3"><span className="text-[11px] text-[#71837a]">ردت الإدارة على رسالتك</span><button onClick={() => hideReply.mutate({ id: message.id })} disabled={hideReply.isPending} className="inline-flex items-center gap-1 rounded-lg border border-[#ead9d6] px-2 py-1 text-[11px] text-[#a14c40]"><Trash2 size={13}/>حذف الرد من حسابي</button></div>', 1)
p.write_text(s)
