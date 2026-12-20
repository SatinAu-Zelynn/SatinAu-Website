/*
  Copyright 2025 缎金SatinAu

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

document.addEventListener("DOMContentLoaded", () => {
  initFriendLinks();
  if (typeof initPageComments === 'function') {
    initPageComments('friendlink-comments', 'friendlink');
  }
});

window.initFriendLinks = initFriendLinks;
function initFriendLinks() {
  const container = document.getElementById("friendlink-container");
  if (!container) return;

  const friendFetch = typeof fetchCdn === 'function' ? fetchCdn : fetch;
  const yamlUrl = typeof fetchCdn === 'function' ? '/data/friendlink.yaml' : `${getCdnBaseUrl()}/data/friendlink.yaml`;

  friendFetch(yamlUrl)
    .then(res => {
      if (!res.ok) throw new Error("Network response was not ok");
      return res.text();
    })
    .then(text => {
      if (!container.isConnected) return;
      const data = jsyaml.load(text);
      const list = data || [];
      
      container.replaceChildren(); // 清空

      list.forEach((item) => {
        const a = document.createElement("a");
        a.className = "contact-card";
        a.href = "javascript:void(0);";
        a.setAttribute(
          "onclick",
          `document.getElementById('globalModal').with(this).alert('是否跳转到 ${item.name}？','${item.link}')`
        );

        const avatarSrc = typeof getCdnUrl === 'function' ? getCdnUrl(item.avatar) : item.avatar;

        a.innerHTML = `
          <div class="icon">
            <img src="${avatarSrc}" alt="${item.name}" loading="lazy" decoding="async">
          </div>
          <div class="text">
            <div class="label">${item.name}</div>
            <div class="value">${item.desc}</div>
          </div>
        `;

        container.appendChild(a);
      });

      if (typeof window.refreshScrollAnimations === 'function') {
        window.refreshScrollAnimations(false);
      }
    })
    .catch(err => {
      console.error("友情链接加载失败：", err);
      if (typeof jsyaml === 'undefined') {
        console.error("错误：未找到 jsyaml 对象，请在 HTML 中引入 js-yaml 库。");
      }
      container.innerHTML = `<p style="opacity:1;">加载失败，请稍后重试。</p>`;
    });
}