# MuscleAtlas Pro — Интерактивный видео-атлас прокачки мышц

Готовый сайт с интерактивной анатомической картой тела (**Спереди** и **Сзади**), встроенным **60 FPS видеоплеером биомеханики** (работает мгновенно без VPN) и подборками видеороликов на **Rutube, VK Видео и YouTube** для каждого вида инвентаря:
- 🤸 **Свой вес**
- 🏋️ **Гантели**
- 🔩 **Штанга**
- 💣 **Гиря**
- 🏗️ **Турник / Брусья / Тренажёры**

---

## Бесплатный запуск на вашем GitHub Pages (за 1 минуту)

Проект уже настроен с автоматическим GitHub Actions workflow (`.github/workflows/deploy.yml`).

### Вариант А — Прямо в браузере (без установки Git)
1. Скачайте готовый архив `muscle-atlas-pro.zip` из рабочей области и распакуйте его.
2. Перейдите на [https://github.com/new](https://github.com/new), введите имя репозитория `muscle-atlas`, выберите **Public** и нажмите **Create repository**.
3. На странице репозитория нажмите ссылку **uploading an existing file**, перетащите все файлы и папки проекта (`index.html`, `css/`, `js/`, `.github/`) и нажмите **Commit changes**.
4. Откройте вкладку **Settings → Pages** и в поле **Build and deployment → Source** выберите **GitHub Actions** (или **Deploy from a branch → main / root**).
5. Через ~30 секунд ваш сайт будет работать бесплатно и бессрочно по адресу:
   `https://ВАШ_НИК.github.io/muscle-atlas/`

### Вариант Б — Через командную строку Git
```bash
git init
git add .
git commit -m "Initial release: MuscleAtlas Pro"
git branch -M main
git remote add origin https://github.com/ВАШ_НИК/muscle-atlas.git
git push -u origin main
```

### Вариант В — Моментальный хостинг перетаскиванием папки
Откройте [Netlify Drop](https://app.netlify.com/drop) или [Cloudflare Pages](https://pages.cloudflare.com/) и перетащите архив `muscle-atlas-pro.zip` мышкой — вы сразу получите публичную HTTPS-ссылку.
