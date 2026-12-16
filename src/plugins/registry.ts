import type { LocalForgePlugin } from './types';

class PluginRegistry {
  private readonly plugins = new Map<string, LocalForgePlugin>();

  register(plugin: LocalForgePlugin): void {
    if (!plugin.id || !plugin.name) {
      throw new Error('LocalForgePlugin requires non-empty "id" and "name".');
    }
    if (!plugin.run && !plugin.Component) {
      throw new Error(
        `Plugin "${plugin.id}" must implement either "run()" or "Component".`
      );
    }
    this.plugins.set(plugin.id, plugin);
  }

  registerMany(list: LocalForgePlugin[]): void {
    for (const plugin of list) {
      this.register(plugin);
    }
  }

  unregister(id: string): boolean {
    return this.plugins.delete(id);
  }

  get(id: string): LocalForgePlugin | undefined {
    return this.plugins.get(id);
  }

  list(): LocalForgePlugin[] {
    return Array.from(this.plugins.values());
  }

  findForFile(fileName: string): LocalForgePlugin[] {
    const lower = fileName.toLowerCase();
    return this.list().filter((p) =>
      p.acceptedExtensions.some(
        (ext) => ext === '*' || lower.endsWith(ext.toLowerCase())
      )
    );
  }
}

export const pluginRegistry = new PluginRegistry();
