interface MdNode {
  type?: string;
  value?: string;
  children?: MdNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
  };
}

const CALLOUT_PATTERN = /^\[!(NOTE|TIP|WARNING|IMPORTANT)\]\s*/i;

/**
 * 将 GitHub 风格提示块：
 * > [!NOTE]
 * > 内容
 * 转换为带 callout 类名的 div，由全局样式渲染标题与边框。
 */
export function remarkCallouts() {
  return (tree: MdNode): void => {
    const visit = (node: MdNode): void => {
      if (node.type === 'blockquote' && Array.isArray(node.children) && node.children.length > 0) {
        const firstBlock = node.children[0];
        const firstInline = firstBlock?.type === 'paragraph' ? firstBlock.children?.[0] : undefined;
        if (firstInline?.type === 'text' && typeof firstInline.value === 'string') {
          const match = CALLOUT_PATTERN.exec(firstInline.value);
          if (match) {
            const kind = match[1].toLowerCase();
            const remaining = firstInline.value.slice(match[0].length);
            if (remaining.trim().length > 0) {
              firstInline.value = remaining;
            } else {
              firstBlock!.children = firstBlock!.children?.slice(1) ?? [];
              if (firstBlock!.children.length === 0) {
                node.children = node.children.slice(1);
              }
            }
            node.data = {
              ...node.data,
              hName: 'div',
              hProperties: {
                ...node.data?.hProperties,
                className: `callout callout-${kind}`,
              },
            };
          }
        }
      }
      node.children?.forEach(visit);
    };

    visit(tree);
  };
}
