# Li Zhijiang · Personal Site

Academic homepage and a small collection of practical tools, hosted on GitHub Pages.

**Live:** [killerovo.github.io](https://killerovo.github.io)

## Structure

```text
.
├── index.html                 # homepage shell
├── contents/                  # editable homepage content
│   ├── config.yml
│   ├── home.md
│   ├── tools.md
│   └── blogs.md
├── tools/
│   └── sichuan-route/         # Sichuan Lixiaolu route guide
│       ├── index.html
│       ├── styles.css
│       ├── app.js
│       ├── data/               # route points and geometry
│       └── vendor/             # local Leaflet assets
├── static/                    # shared homepage styles, scripts, and assets
└── ui.html                    # U&I page
```

## Stack

- Vanilla HTML, CSS, and JavaScript
- Markdown and YAML content loaded by the homepage
- Leaflet with OpenStreetMap tiles for the route guide
- Supabase REST API for the optional site visitor counter

## Local development

Serve the repository root with any static file server, then open `index.html`. The route guide is available at `tools/sichuan-route/`.

## License

MIT
