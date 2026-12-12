from pathlib import Path
p=Path('/home/ubuntu/medad-platform/client/src/pages/Student.tsx')
s=p.read_text()
old='</a>}<button disabled={progress.isPending}'
new='</a>}{lesson.youtubeUrl && <span className="inline-flex items-center gap-1 rounded-lg bg-white/75 px-3 py-2 text-xs font-bold"><Play size={14}/>يوتيوب</span>}<button disabled={progress.isPending}'
s=s.replace(old,new,1)
old='className="mt-4 w-full"/>}</>}</div>{tasks.length > 0'
new='className="mt-4 w-full"/>}{!locked && youtubeEmbedUrl(lesson.youtubeUrl) && <div className="mt-4 aspect-video overflow-hidden rounded-2xl"><iframe className="h-full w-full" src={youtubeEmbedUrl(lesson.youtubeUrl)!} title={lesson.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div>}</>}</div>{tasks.length > 0'
s=s.replace(old,new,1)
p.write_text(s)
