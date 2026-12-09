# honkit-plugin-minitype

[![NPM Version](https://img.shields.io/npm/v/honkit-plugin-minitype)](https://www.npmjs.com/package/honkit-plugin-minitype) [![CI](https://github.com/eggplants/honkit-plugin-minitype/actions/workflows/ci.yaml/badge.svg)](https://github.com/eggplants/honkit-plugin-minitype/actions/workflows/ci.yaml)

[minitype](https://typeset.jp) で PDF を生成しダウンロードボタンを追加する [HonKit](https://honkit.netlify.app/) プラグイン

## 注意

[`@minitype/minitype`](https://www.npmjs.com/package/@minitype/minitype) は [PolyForm Noncommercial 1.0.0](https://github.com/PolyForm-Project/PolyForm-Noncommercial) であり、商用利用には [minitype の作者への問い合わせ](https://typeset.jp/contact/)が必要。

生成した PDF はライセンス対象外。

## 使い方

```sh
pnpm add -D honkit-plugin-minitype
pnpm approve-builds better-sqlite3
```

`book.json` に以下を追記する。

```json
{
  "plugins": ["minitype"],
  "pluginsConfig": {
    "minitype": {
      "size": "B5"
    }
  }
}
```

`honkit build` を実行すると Web ページに加えて `book.pdf` が生成される。

## `pluginsConfig.minitype`

| 名前        | 既定値       | 内容                          |
| ----------- | ------------ | ----------------------------- |
| `languages` | `["ja"]`     | 多言語の本で PDF を作る言語   |
| `filename`  | `"book.pdf"` | PDF のファイル名              |
| `size`      | `"A5"`       | 用紙。`A3`〜`A6`、`B3`〜`B6`  |
| `fontSize`  | `9`          | 本文の大きさ（pt）            |
| `cover`     | `true`       | タイトル・説明・著者の表紙    |
| `toc`       | `true`       | 目次                          |
| `button`    | `true`       | ツールバーに PDF ボタンを表示 |

PDF ボタンは、ブラウザが PDF を表示できる場合新しいタブで PDF を開き、できない場合はダウンロードする。

`honkit serve` は変更毎に PDF を生成するが、 `MINITYPE_PDF=0` で抑制可能。

```sh
MINITYPE_PDF=0 pnpm exec honkit serve
```

## ライセンス

[MIT](LICENSE)
