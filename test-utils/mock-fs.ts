/** In-memory stand-in for expo-file-system's File and Directory (paths are plain strings). */
const files = new Map<string, string>();
const dirs = new Set<string>();

export const mockFs = {
  files,
  dirs,
  /** Folder the folder picker returns; null = the user closed it. */
  pickedDir: null as string | null,
  /** File the file picker returns; null = cancelled. */
  pickedFile: null as string | null,
  /** Next write leaves a partial file and fails, like a full disk. */
  failWrite: false,
  reset() {
    files.clear();
    dirs.clear();
    this.pickedDir = null;
    this.pickedFile = null;
    this.failWrite = false;
  },
};

const pathOf = (parent: unknown, name?: string) => {
  const base = parent instanceof Directory ? parent.uri : String(parent);
  return name === undefined ? base : `${base}/${name}`;
};

export const Paths = { document: 'doc' };

export class File {
  uri: string;
  constructor(parent: unknown, name?: string) {
    this.uri = pathOf(parent, name);
  }
  get name() {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }
  get exists() {
    return files.has(this.uri);
  }
  text() {
    return Promise.resolve(files.get(this.uri) ?? '');
  }
  write(s: string) {
    if (mockFs.failWrite) {
      mockFs.failWrite = false;
      files.set(this.uri, s.slice(0, 3));
      return Promise.reject(new Error('No space left on device'));
    }
    files.set(this.uri, s);
    return Promise.resolve();
  }
  delete() {
    files.delete(this.uri);
  }
  move(dest: File) {
    files.set(dest.uri, files.get(this.uri) ?? '');
    files.delete(this.uri);
    return Promise.resolve();
  }
  static pickFileAsync() {
    const f = mockFs.pickedFile;
    return Promise.resolve(
      f ? { canceled: false, result: new File(f) } : { canceled: true, result: null },
    );
  }
}

export class Directory {
  uri: string;
  constructor(parent: unknown, name?: string) {
    this.uri = pathOf(parent, name);
  }
  get exists() {
    return dirs.has(this.uri);
  }
  create() {
    dirs.add(this.uri);
  }
  list() {
    return [...files.keys()]
      .filter((p) => p.slice(0, p.lastIndexOf('/')) === this.uri)
      .map((p) => new File(p));
  }
  createFile(name: string) {
    const f = new File(this, name);
    files.set(f.uri, '');
    return f;
  }
  static pickDirectoryAsync() {
    const d = mockFs.pickedDir;
    return d ? Promise.resolve(new Directory(d)) : Promise.reject(new Error('cancelled'));
  }
}
