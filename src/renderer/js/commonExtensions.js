export const EXTENSION_FORMAT = /^\.[a-z0-9][a-z0-9_-]{0,23}$/;

export const extensionNotes = {
  ".ts": "Code TypeScript. Sert aussi aux vidéos MPEG-TS (enregistrements TV)",
  ".mts": "Vidéo de caméscope AVCHD. Sert aussi aux modules TypeScript"
};

export const commonExtensions = {
  "Documents": {
    name: "Documents",
    extensions: [
      ".pdf", ".doc", ".docx", ".docm", ".dot", ".dotx", ".dotm", ".odt", ".ott", ".fodt", ".rtf", ".txt",
      ".md", ".markdown", ".rst", ".adoc", ".log", ".nfo", ".wri", ".abw", ".sxw", ".odm",
      ".xls", ".xlsx", ".xlsm", ".xlsb", ".xlt", ".xltx", ".xltm", ".xla", ".xlam", ".ods", ".ots", ".fods",
      ".sxc", ".csv", ".tsv", ".dif", ".slk", ".numbers",
      ".ppt", ".pptx", ".pptm", ".pps", ".ppsx", ".ppsm", ".pot", ".potx", ".potm", ".odp", ".otp", ".fodp",
      ".sxi", ".key", ".pages",
      ".one", ".onepkg", ".enex", ".xps", ".oxps", ".ps", ".wpd", ".wps", ".hwp", ".chm", ".hlp",
      ".odg", ".odf", ".vsd", ".vsdx", ".vsdm", ".vss", ".vst", ".vstx", ".vdx", ".drawio", ".xmind",
      ".mpp", ".mpt",
      ".gdoc", ".gsheet", ".gslides", ".gdraw", ".gform",
      ".ofx", ".qif", ".qfx",
      ".tex", ".ltx", ".lyx", ".bib", ".sty", ".cls",
      ".indd", ".idml", ".qxp", ".pub", ".afpub", ".sla"
    ]
  },

  "Livres numériques": {
    name: "Livres numériques",
    extensions: [
      ".epub", ".kepub", ".mobi", ".azw", ".azw3", ".azw4", ".kfx", ".kpf", ".prc", ".fb2", ".djvu", ".djv",
      ".lit", ".lrf", ".tcr", ".ibooks", ".acsm", ".opf", ".htmlz",
      ".cbz", ".cbr", ".cb7", ".cbt", ".cba"
    ]
  },

  "Images": {
    name: "Images",
    extensions: [
      ".jpg", ".jpeg", ".jpe", ".jfif", ".png", ".apng", ".gif", ".bmp", ".dib", ".tif", ".tiff",
      ".webp", ".avif", ".avifs", ".heic", ".heif", ".jxl", ".jp2", ".j2k", ".jpf", ".jpx", ".jxr", ".wdp", ".hdp",
      ".svg", ".svgz", ".ico", ".icns", ".cur", ".ani",
      ".emf", ".wmf", ".tga", ".pcx", ".dds", ".exr", ".hdr", ".qoi", ".ppm", ".pgm", ".pbm", ".xbm", ".xpm",
      ".pct", ".pict", ".mng", ".bpg", ".fits", ".dcm", ".jps", ".mpo", ".thm", ".xmp",
      ".psd", ".psb", ".ai", ".eps", ".cdr", ".cpt", ".xcf", ".kra", ".clip", ".ora", ".pdn", ".psp", ".pspimage",
      ".sai", ".mdp", ".procreate", ".ase", ".aseprite",
      ".afphoto", ".afdesign", ".sketch", ".fig", ".xd",
      ".raw", ".dng", ".cr2", ".cr3", ".crw", ".nef", ".nrw", ".arw", ".srf", ".sr2",
      ".orf", ".rw2", ".rwl", ".raf", ".pef", ".srw", ".x3f", ".3fr", ".erf", ".kdc", ".dcr", ".mrw",
      ".mef", ".mos", ".iiq", ".gpr"
    ]
  },

  "Vidéo": {
    name: "Vidéo",
    extensions: [
      ".mp4", ".m4v", ".mp4v", ".mkv", ".mk3d", ".webm", ".avi", ".mov", ".qt", ".wmv", ".asf", ".flv", ".f4v",
      ".mpg", ".mpeg", ".mpe", ".mpv", ".m1v", ".m2v", ".m2ts", ".mts", ".tp", ".trp", ".tod", ".vob", ".ifo", ".bup",
      ".3gp", ".3gpp", ".3g2", ".ogv", ".ogm", ".divx", ".xvid", ".rm", ".rmvb", ".amv", ".nsv", ".bik", ".gifv",
      ".wtv", ".dvr-ms", ".dav", ".hevc", ".h264", ".h265", ".264", ".265", ".av1", ".ivf", ".yuv", ".y4m",
      ".mxf", ".dv", ".braw", ".r3d", ".rec", ".insv", ".lrv",
      ".prproj", ".fcpxml", ".fcpbundle", ".veg", ".kdenlive", ".drp", ".mlt", ".osp", ".wfp", ".vproj",
      ".wlmp", ".mswmm", ".camproj", ".camrec", ".trec",
      ".srt", ".sub", ".idx", ".ass", ".ssa", ".vtt", ".sbv", ".smi", ".usf", ".ttml", ".dfxp", ".scc"
    ]
  },

  "Audio": {
    name: "Audio",
    extensions: [
      ".mp3", ".mp2", ".mp1", ".mpa", ".m4a", ".m4b", ".m4p", ".m4r", ".aac", ".adts", ".ogg", ".oga", ".mogg",
      ".opus", ".wma", ".weba", ".mka", ".3ga",
      ".flac", ".wav", ".wave", ".bwf", ".w64", ".rf64", ".aif", ".aiff", ".aifc", ".alac", ".ape", ".wv", ".tta",
      ".tak", ".shn", ".dsf", ".dff",
      ".mpc", ".spx", ".amr", ".awb", ".gsm", ".qcp", ".caf", ".ra", ".ram", ".ac3", ".dts", ".au", ".snd", ".voc",
      ".aa", ".aax", ".act", ".dss", ".ds2", ".cda",
      ".mid", ".midi", ".rmi", ".kar", ".mod", ".it", ".s3m", ".xm", ".mtm", ".spc", ".vgm", ".sf2", ".sfz",
      ".als", ".flp", ".ptx", ".ptf", ".cpr", ".npr", ".rpp", ".logicx", ".band", ".aup", ".aup3", ".sesx",
      ".song", ".ardour", ".mmpz", ".omf", ".nki", ".fxp", ".fxb", ".vstpreset",
      ".sib", ".mscz", ".mscx", ".musx", ".mus", ".mxl", ".musicxml", ".gp", ".gp3", ".gp4", ".gp5",
      ".m3u", ".m3u8", ".pls", ".wpl", ".asx", ".xspf", ".cue", ".lrc"
    ]
  },

  "Animation": {
    name: "Animation",
    extensions: [
      ".swf", ".fla", ".xfl", ".aep", ".aepx", ".aet", ".ffx", ".mogrt",
      ".lottie", ".tgs", ".riv", ".sif", ".sifz", ".tvpp", ".spine", ".scml", ".moho", ".anime", ".tnz", ".pclx"
    ]
  },

  "3D et plans": {
    name: "3D et plans",
    extensions: [
      ".obj", ".mtl", ".fbx", ".blend", ".c4d", ".max", ".ma", ".mb", ".3ds", ".dae", ".abc", ".lwo", ".lws",
      ".hip", ".hipnc", ".gltf", ".glb", ".usd", ".usda", ".usdc", ".usdz", ".ply", ".drc", ".wrl", ".vrml", ".x3d",
      ".bvh", ".vmd", ".pmx", ".pmd", ".vrm", ".vdb", ".ztl", ".zpr", ".zbr", ".spp", ".sbs", ".sbsar",
      ".stl", ".3mf", ".amf", ".gcode", ".bgcode", ".ufp", ".ctb", ".lys", ".sl1",
      ".dwg", ".dxf", ".dwt", ".dwf", ".dwfx", ".dgn", ".skp", ".3dm", ".rvt", ".rfa", ".rte", ".ifc", ".pln",
      ".f3d", ".f3z", ".fcstd", ".scad", ".step", ".stp", ".iges", ".igs", ".brep", ".sat", ".jt", ".x_t", ".x_b",
      ".sldprt", ".sldasm", ".slddrw", ".easm", ".eprt", ".ipt", ".iam", ".idw", ".ipn",
      ".catpart", ".catproduct", ".catdrawing", ".prt", ".e57", ".las", ".laz"
    ]
  },

  "Archives": {
    name: "Archives",
    extensions: [
      ".zip", ".zipx", ".rar", ".7z", ".s7z", ".tar", ".gz", ".gzip", ".tgz", ".taz", ".bz2", ".bzip2", ".tbz", ".tbz2",
      ".xz", ".txz", ".zst", ".tzst", ".lz", ".tlz", ".lzma", ".lz4", ".br", ".sz", ".z", ".cab", ".cpio", ".xar", ".shar",
      ".ace", ".arc", ".arj", ".lzh", ".lha", ".uue", ".zoo", ".alz", ".pea", ".zpaq", ".sit", ".sitx",
      ".wim", ".esd", ".swm", ".par", ".par2", ".001", ".r00", ".z01", ".war", ".ear",
      ".iso", ".img", ".bin", ".nrg", ".mds", ".ccd", ".daa", ".uif", ".isz", ".udf", ".toast", ".dmg",
      ".vhd", ".vhdx", ".vmdk", ".vdi", ".qcow2", ".hdd", ".ova", ".ovf"
    ]
  },

  "Programmes": {
    name: "Programmes",
    extensions: [
      ".exe", ".msi", ".msix", ".msixbundle", ".appx", ".appxbundle", ".appinstaller", ".application",
      ".msp", ".msu", ".msm", ".mst", ".com", ".scr", ".pif", ".cpl", ".msc", ".gadget",
      ".dll", ".ocx", ".drv", ".sys", ".inf", ".ax", ".mui", ".efi",
      ".jar", ".air", ".apk", ".apks", ".apkm", ".xapk", ".aab", ".ipa", ".ipsw",
      ".xpi", ".crx", ".vsix", ".nupkg", ".gem", ".whl", ".hex", ".uf2",
      ".appimage", ".flatpak", ".snap", ".run", ".deb", ".rpm", ".app", ".pkg", ".mpkg",
      ".so", ".dylib", ".ko", ".elf"
    ]
  },

  "Raccourcis et liens": {
    name: "Raccourcis et liens",
    extensions: [
      ".lnk", ".appref-ms", ".url", ".website", ".webloc", ".inetloc", ".desktop",
      ".torrent", ".magnet", ".nzb", ".metalink", ".rdp", ".vnc", ".ica"
    ]
  },

  "Code": {
    name: "Code",
    extensions: [
      ".html", ".htm", ".xhtml", ".mht", ".mhtml", ".css", ".scss", ".sass", ".less", ".styl", ".pcss",
      ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".astro", ".mdx", ".wasm", ".wat", ".map",
      ".code-workspace", ".sublime-project", ".sublime-workspace",
      ".php", ".phtml", ".asp", ".aspx", ".asmx", ".ashx", ".master", ".jsp", ".cshtml", ".razor",
      ".erb", ".ejs", ".twig", ".hbs", ".tpl", ".liquid", ".njk", ".pug", ".jade", ".haml",
      ".py", ".pyw", ".pyi", ".pyx", ".pyc", ".ipynb", ".rb", ".rake", ".gemspec", ".pl", ".pm", ".lua",
      ".r", ".rmd", ".qmd", ".jl", ".m", ".mm", ".do", ".sas",
      ".java", ".class", ".kt", ".kts", ".scala", ".groovy", ".gradle", ".clj", ".smali",
      ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".hh", ".hxx", ".inl", ".ipp", ".tpp", ".ixx", ".cu", ".inc",
      ".cs", ".csx", ".vb", ".bas", ".fs", ".fsx", ".rs", ".go", ".swift",
      ".dart", ".zig", ".nim", ".asm", ".ex", ".exs", ".erl", ".hs", ".elm", ".coffee", ".sol", ".cr", ".hx",
      ".pas", ".pp", ".dpr", ".lpr", ".d", ".f", ".f90", ".for", ".cbl", ".cob", ".adb", ".ads",
      ".lisp", ".el", ".scm", ".rkt", ".ml", ".mli", ".tcl", ".awk", ".v", ".sv", ".vhdl", ".ino",
      ".gd", ".tscn", ".shader", ".glsl", ".hlsl", ".vert", ".frag", ".wgsl", ".qml",
      ".sh", ".bash", ".zsh", ".fish", ".ksh", ".csh", ".command", ".scpt", ".applescript",
      ".ps1", ".psm1", ".psd1", ".ps1xml", ".bat", ".cmd", ".vbs", ".vbe", ".wsf", ".jse", ".hta",
      ".ahk", ".au3", ".reg", ".nsi", ".nsh", ".iss",
      ".json", ".jsonc", ".json5", ".jsonl", ".ndjson", ".xml", ".xaml", ".xsd", ".xsl", ".xslt", ".dtd", ".wsdl",
      ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf", ".config", ".properties", ".plist", ".env",
      ".proto", ".graphql", ".tf", ".tfvars", ".hcl", ".bicep", ".nix", ".dockerfile", ".http", ".rest",
      ".patch", ".diff", ".lock", ".po", ".webmanifest", ".manifest", ".resx", ".rc", ".def",
      ".o", ".a", ".lib", ".pdb",
      ".sln", ".csproj", ".vbproj", ".fsproj", ".vcxproj", ".props", ".targets", ".pbxproj", ".storyboard", ".xib",
      ".cmake", ".mk", ".mak", ".ninja", ".bzl"
    ]
  },

  "Polices": {
    name: "Polices",
    extensions: [
      ".ttf", ".otf", ".ttc", ".otc", ".woff", ".woff2", ".eot",
      ".fon", ".fnt", ".pfm", ".pfb", ".pfa", ".afm", ".compositefont",
      ".dfont", ".suit", ".bdf", ".pcf", ".otb", ".ufo", ".sfd", ".glyphs", ".vfb", ".ttx"
    ]
  },

  "E-mails et contacts": {
    name: "E-mails et contacts",
    extensions: [
      ".eml", ".emlx", ".msg", ".oft", ".mbox", ".mbx", ".pst", ".ost", ".olm", ".dbx", ".nws", ".nk2",
      ".vcf", ".vcard", ".contact", ".wab", ".pab", ".ldif",
      ".ics", ".ical", ".ifb", ".vcs"
    ]
  },

  "Bases de données": {
    name: "Bases de données",
    extensions: [
      ".sql", ".sqlite", ".sqlite3", ".sqlitedb", ".db", ".db3", ".duckdb", ".rdb",
      ".mdb", ".accdb", ".accde", ".accdr", ".accdt", ".adp", ".mde", ".odb", ".kexi", ".wdb", ".fp7", ".fmp12",
      ".mdf", ".ndf", ".ldf", ".sdf", ".dacpac", ".bacpac", ".dbf", ".frm", ".ibd", ".myd", ".myi", ".mwb",
      ".fdb", ".gdb", ".edb", ".realm",
      ".dump", ".bson", ".parquet", ".feather", ".arrow", ".orc", ".avro",
      ".h5", ".hdf5", ".nc", ".mat", ".npy", ".npz", ".pkl", ".rds", ".rdata", ".dta"
    ]
  },

  "Cartes et GPS": {
    name: "Cartes et GPS",
    extensions: [
      ".gpx", ".kml", ".kmz", ".fit", ".tcx", ".igc", ".nmea", ".loc", ".wpt", ".ov2", ".itn",
      ".geojson", ".topojson", ".shp", ".shx", ".prj", ".gpkg", ".mbtiles", ".osm", ".pbf", ".hgt",
      ".qgs", ".qgz", ".mxd", ".aprx", ".lyr"
    ]
  },

  "Jeux": {
    name: "Jeux",
    extensions: [
      ".nes", ".fds", ".sfc", ".smc", ".gb", ".gbc", ".gba", ".nds", ".3dsx", ".cia", ".n64", ".z64", ".v64",
      ".gcm", ".gcz", ".rvz", ".wbfs", ".wux", ".xci", ".nsp", ".nsz",
      ".gen", ".sms", ".gg", ".pce", ".ngp", ".a26", ".lnx", ".rom", ".cso", ".chd", ".pbp", ".ips", ".bps",
      ".sav", ".srm", ".dsv",
      ".mcworld", ".mcpack", ".mcaddon", ".mctemplate", ".osz", ".osk",
      ".wad", ".pk3", ".pak", ".vpk", ".bsp", ".love", ".unitypackage", ".uasset", ".umap"
    ]
  },

  "Certificats et clés": {
    name: "Certificats et clés",
    extensions: [
      ".cer", ".crt", ".pem", ".der", ".pfx", ".p12", ".p7b", ".p7c", ".p7s", ".p7m", ".csr", ".crl",
      ".jks", ".keystore", ".ppk", ".asc", ".gpg", ".pgp", ".sig", ".ovpn", ".kdbx", ".kdb"
    ]
  }
};

const INSTALLER_EXTENSIONS = [".exe", ".msi", ".msix", ".msixbundle", ".appx", ".appxbundle", ".apk"];

export const starterBoxes = [
  { name: "Images", extensions: commonExtensions["Images"].extensions },
  { name: "Documents", extensions: commonExtensions["Documents"].extensions },
  { name: "Vidéos", extensions: commonExtensions["Vidéo"].extensions },
  { name: "Musique", extensions: commonExtensions["Audio"].extensions },
  { name: "Archives", extensions: commonExtensions["Archives"].extensions },
  { name: "Programmes", extensions: INSTALLER_EXTENSIONS }
];
