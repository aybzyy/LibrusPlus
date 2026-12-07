const indexById = rows => new Map((rows || []).map(row => [String(row.Id),row]));
const disabled = value => [false,0,'0','false'].includes(value);
const enabled = value => [true,1,'1','true'].includes(value);

export function createDiary() {
  let profile, previous, alerts = [];
  return async function synchronize(read) {
    const me = (await read('Me')).Me;
    if (!me?.Account?.UserId) throw new Error('LOGIN');
    const account = [me.Account.UserId, me.User?.Id || me.User?.FirstName, me.Class?.Id].join('-');
    const optional = endpoint => read(endpoint).catch(() => ({}));
    const [grades, subjects, lessons, categories, notices] = await Promise.all([
      read('Grades'),optional('Subjects'),optional('Lessons'),optional('Grades/Categories'),optional('SchoolNotices')
    ]);
    if (!Array.isArray(grades.Grades)) throw new Error('Niepoprawna odpowiedź dziennika.');
    const subjectMap = indexById(subjects.Subjects), lessonMap = indexById(lessons.Lessons);
    const categoryMap = indexById(categories.Categories || categories.GradesCategories);
    const items = grades.Grades.map(g => {
      const subject = g.Subject?.Id ?? lessonMap.get(String(g.Lesson?.Id))?.Subject?.Id;
      const category = categoryMap.get(String(g.Category?.Id));
      const weight = g.Weight ?? category?.Weight;
      return {id:'g-' + g.Id,type:'grade',value:String(g.Grade),subject:String(subject ?? 'unknown'),
        title:subjectMap.get(String(subject))?.Name || (subject ? 'Przedmiot ' + subject : 'Nieznany przedmiot'),
        category:category?.Name || (g.Category?.Id ? 'Kategoria ' + g.Category.Id : 'Bez kategorii'),
        weight:weight == null ? 1 : Number(weight), semester:String(g.Semester ?? ''),
        counts:!disabled(g.CountsToAverage) && !disabled(category?.CountsToAverage) &&
          ![g.IsSemester,g.IsSemesterProposition,g.IsFinal,g.IsFinalProposition].some(enabled),
        date:g.AddDate || g.Date || ''};
    });
    const noticesAvailable = Array.isArray(notices.SchoolNotices);
    for (const n of notices.SchoolNotices || []) items.push({id:'n-'+n.Id,type:'notice',
      title:n.Subject || 'Ogłoszenie szkolne',date:n.CreationDate || n.StartDate || ''});
    items.sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id,'pl',{numeric:true}));
    if (profile !== account) { previous = undefined; alerts = []; }
    const next = new Map(items.map(i => [i.id,i.value ?? i.title]));
    if (previous) {
      const changes = items.filter(i => next.get(i.id) !== previous.get(i.id));
      alerts = [...changes.map(i => ({...i,key:Date.now()+'-'+i.id})),...alerts].slice(0,100);
      if (!noticesAvailable) for (const [k,v] of previous) if (k.startsWith('n-')) next.set(k,v);
    }
    previous = next;
    profile = account;
    return {state:'online',account,items,alerts,name:me.User?.FirstName,noticesAvailable,updated:Date.now()};
  };
}

export function weightedMean(grades) {
  let total = 0, weights = 0, count = 0;
  for (const g of grades) {
    const match = /^([1-6])([+-]?)$/.exec(g.value.trim());
    if (!g.counts || !match || !(g.weight > 0) || !Number.isFinite(g.weight)) continue;
    const value = Number(match[1]) + ({'+':0.5,'-':-0.25,'':0}[match[2]]);
    total += value * g.weight;
    weights += g.weight;
    count++;
  }
  return {value:weights ? total/weights : null,count};
}
